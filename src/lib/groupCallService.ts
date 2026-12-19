import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import type { GroupCallSignalPayload } from "./groupCallTypes";
import { validateGroupCallSignal } from "./groupCallLogic";

const LOCAL_GROUP_BC_NAME = "syroo_group_call_v1";
const LOBBY_CHANNEL_NAME = "syroo-group-call-lobby";

let localGroupChannel: BroadcastChannel | null = null;
function getLocalGroupChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!localGroupChannel) {
    localGroupChannel = new BroadcastChannel(LOCAL_GROUP_BC_NAME);
  }
  return localGroupChannel;
}

export function subscribeGroupCallLobby(
  currentUserId: string,
  onSignal: (signal: GroupCallSignalPayload) => void
): () => void {
  if (!isSupabaseConfigured) {
    const bc = getLocalGroupChannel();
    if (!bc) return () => {};
    const handler = (event: MessageEvent) => {
      const valid = validateGroupCallSignal(event.data);
      if (!valid) return;
      if (valid.fromUserId === currentUserId) return;
      if (
        valid.kind !== "group_room_announce" &&
        valid.kind !== "group_room_end" &&
        valid.kind !== "group_invite"
      ) {
        return;
      }
      if (valid.toUserId && valid.toUserId !== currentUserId) return;
      onSignal(valid);
    };
    bc.addEventListener("message", handler);
    return () => bc.removeEventListener("message", handler);
  }

  const lobby = supabase
    .channel(LOBBY_CHANNEL_NAME)
    .on("broadcast", { event: "group_signal" }, ({ payload }) => {
      const valid = validateGroupCallSignal(payload);
      if (!valid || valid.fromUserId === currentUserId) return;
      onSignal(valid);
    })
    .subscribe();

  const inbox = supabase
    .channel(`syroo-group-call-inbox:${currentUserId}`)
    .on("broadcast", { event: "group_signal" }, ({ payload }) => {
      const valid = validateGroupCallSignal(payload);
      if (!valid || valid.fromUserId === currentUserId) return;
      if (valid.toUserId && valid.toUserId !== currentUserId) return;
      onSignal(valid);
    })
    .subscribe();

  return () => {
    void supabase.removeChannel(lobby);
    void supabase.removeChannel(inbox);
  };
}

export async function broadcastGroupLobbySignal(payload: GroupCallSignalPayload): Promise<void> {
  if (!isSupabaseConfigured) {
    getLocalGroupChannel()?.postMessage(payload);
    return;
  }

  const ch = supabase.channel(LOBBY_CHANNEL_NAME);
  try {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 2500);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await ch.send({
      type: "broadcast",
      event: "group_signal",
      payload,
    });
  } finally {
    setTimeout(() => {
      void supabase.removeChannel(ch);
    }, 600);
  }
}

export async function sendGroupInboxInvite(
  targetUserId: string,
  payload: GroupCallSignalPayload
): Promise<void> {
  const targeted: GroupCallSignalPayload = { ...payload, toUserId: targetUserId };
  if (!isSupabaseConfigured) {
    getLocalGroupChannel()?.postMessage(targeted);
    return;
  }

  const ch = supabase.channel(`syroo-group-call-inbox:${targetUserId}`);
  try {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 2500);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await ch.send({
      type: "broadcast",
      event: "group_signal",
      payload: targeted,
    });
  } finally {
    setTimeout(() => {
      void supabase.removeChannel(ch);
    }, 600);
  }
}

export class GroupRoomTransport {
  private roomId: string;
  private currentUserId: string;
  private sbChannel: ReturnType<typeof supabase.channel> | null = null;
  private readyPromise: Promise<void> | null = null;
  private bcHandler: ((event: MessageEvent) => void) | null = null;
  private disposed = false;

  constructor(
    roomId: string,
    currentUserId: string,
    onSignal: (signal: GroupCallSignalPayload) => void
  ) {
    this.roomId = roomId;
    this.currentUserId = currentUserId;

    if (!isSupabaseConfigured) {
      const bc = getLocalGroupChannel();
      if (bc) {
        this.bcHandler = (event: MessageEvent) => {
          const valid = validateGroupCallSignal(event.data);
          if (!valid) return;
          if (valid.roomId !== this.roomId) return;
          if (valid.fromUserId === this.currentUserId) return;
          if (valid.toUserId && valid.toUserId !== this.currentUserId) return;
          onSignal(valid);
        };
        bc.addEventListener("message", this.bcHandler);
      }
      return;
    }

    const ch = supabase.channel(`syroo-group-call-room:${roomId}`);
    this.sbChannel = ch;
    ch.on("broadcast", { event: "group_signal" }, ({ payload }) => {
      const valid = validateGroupCallSignal(payload);
      if (!valid) return;
      if (valid.roomId !== this.roomId) return;
      if (valid.fromUserId === this.currentUserId) return;
      if (valid.toUserId && valid.toUserId !== this.currentUserId) return;
      onSignal(valid);
    });

    this.readyPromise = new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 3000);
      ch.subscribe((status) => {
        if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }

  async send(payload: GroupCallSignalPayload): Promise<void> {
    if (this.disposed) return;
    if (!isSupabaseConfigured) {
      getLocalGroupChannel()?.postMessage(payload);
      return;
    }
    if (this.readyPromise) {
      await this.readyPromise;
    }
    if (this.disposed || !this.sbChannel) return;
    await this.sbChannel.send({
      type: "broadcast",
      event: "group_signal",
      payload,
    });
  }

  sendBeaconFallback(payload: GroupCallSignalPayload): void {
    if (!isSupabaseConfigured) {
      getLocalGroupChannel()?.postMessage(payload);
      return;
    }
    if (this.sbChannel && !this.disposed) {
      void this.sbChannel.send({
        type: "broadcast",
        event: "group_signal",
        payload,
      });
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.bcHandler) {
      getLocalGroupChannel()?.removeEventListener("message", this.bcHandler);
      this.bcHandler = null;
    }
    const ch = this.sbChannel;
    this.sbChannel = null;
    if (ch) {
      setTimeout(() => {
        void supabase.removeChannel(ch);
      }, 600);
    }
  }
}
