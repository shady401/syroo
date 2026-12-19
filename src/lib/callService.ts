import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import type { CallLogRow, CallSignalPayload } from "./callTypes";
import { validateSignalPayload } from "./callLogic";
import {
  demoDeleteCallLog,
  demoGetCallLogs,
  demoUpdateCallLog,
  demoUpsertCallLog,
  subscribeDemoStore,
} from "./demoStore";

const LOCAL_BC_NAME = "syroo_webrtc_signaling_v1";

// Cached per-session BroadcastChannel for preview multi-tab real WebRTC signaling
let localChannel: BroadcastChannel | null = null;
function getLocalChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!localChannel) {
    localChannel = new BroadcastChannel(LOCAL_BC_NAME);
  }
  return localChannel;
}

export function subscribeCallSignals(
  currentUserId: string,
  onSignal: (signal: CallSignalPayload) => void
): () => void {
  if (!isSupabaseConfigured) {
    const bc = getLocalChannel();
    if (!bc) return () => {};
    const handler = (event: MessageEvent) => {
      const valid = validateSignalPayload(event.data);
      if (!valid) return;
      if (valid.toUserId !== currentUserId) return;
      if (valid.fromUserId === currentUserId) return;
      onSignal(valid);
    };
    bc.addEventListener("message", handler);
    return () => {
      bc.removeEventListener("message", handler);
    };
  }

  const inboxChannel = supabase
    .channel(`syroo-call-inbox:${currentUserId}`)
    .on("broadcast", { event: "signal" }, ({ payload }) => {
      const valid = validateSignalPayload(payload);
      if (!valid) return;
      if (valid.toUserId !== currentUserId) return;
      if (valid.fromUserId === currentUserId) return;
      onSignal(valid);
    })
    .subscribe();

  return () => {
    void supabase.removeChannel(inboxChannel);
  };
}

export async function sendCallSignal(payload: CallSignalPayload): Promise<void> {
  if (!isSupabaseConfigured) {
    const bc = getLocalChannel();
    bc?.postMessage(payload);
    return;
  }

  const targetChannel = supabase.channel(`syroo-call-inbox:${payload.toUserId}`);
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        resolve();
      }, 2500);
      targetChannel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timeout);
          resolve();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          clearTimeout(timeout);
          reject(new Error(`Signaling channel status: ${status}`));
        }
      });
    });

    await targetChannel.send({
      type: "broadcast",
      event: "signal",
      payload,
    });
  } finally {
    // Wait briefly so the WebSocket frame flushes before removing transient channel
    setTimeout(() => {
      void supabase.removeChannel(targetChannel);
    }, 800);
  }
}

// Keep a single warm channel per active target user to guarantee low-latency trickle ICE delivery
export class PeerSignalTransport {
  private targetUserId: string;
  private sbChannel: ReturnType<typeof supabase.channel> | null = null;
  private readyPromise: Promise<void> | null = null;
  private disposed = false;

  constructor(targetUserId: string) {
    this.targetUserId = targetUserId;
    if (isSupabaseConfigured) {
      const ch = supabase.channel(`syroo-call-inbox:${targetUserId}`);
      this.sbChannel = ch;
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
  }

  async send(payload: CallSignalPayload): Promise<void> {
    if (this.disposed) return;
    if (!isSupabaseConfigured) {
      getLocalChannel()?.postMessage(payload);
      return;
    }
    if (this.readyPromise) {
      await this.readyPromise;
    }
    if (this.disposed || !this.sbChannel) return;
    await this.sbChannel.send({
      type: "broadcast",
      event: "signal",
      payload,
    });
  }

  sendBeaconFallback(payload: CallSignalPayload): void {
    if (!isSupabaseConfigured) {
      getLocalChannel()?.postMessage(payload);
      return;
    }
    if (this.sbChannel && !this.disposed) {
      void this.sbChannel.send({
        type: "broadcast",
        event: "signal",
        payload,
      });
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const ch = this.sbChannel;
    this.sbChannel = null;
    if (ch) {
      setTimeout(() => {
        void supabase.removeChannel(ch);
      }, 600);
    }
  }

  get targetId(): string {
    return this.targetUserId;
  }
}

export async function fetchCallLogs(currentUserId: string): Promise<CallLogRow[]> {
  if (!isSupabaseConfigured) {
    return demoGetCallLogs(currentUserId);
  }
  const { data, error } = await (supabase as any)
    .from("call_logs")
    .select("*")
    .or(`caller_id.eq.${currentUserId},callee_id.eq.${currentUserId}`)
    .order("started_at", { ascending: false })
    .limit(100);

  if (error || !Array.isArray(data)) {
    return [];
  }
  return data as CallLogRow[];
}

export async function createCallLog(row: CallLogRow): Promise<CallLogRow> {
  if (!isSupabaseConfigured) {
    return demoUpsertCallLog(row);
  }
  const { data, error } = await (supabase as any)
    .from("call_logs")
    .insert({
      id: row.id,
      conversation_id: row.conversation_id,
      caller_id: row.caller_id,
      callee_id: row.callee_id,
      call_type: row.call_type,
      status: row.status,
      started_at: row.started_at,
      answered_at: row.answered_at,
      ended_at: row.ended_at,
      duration_seconds: row.duration_seconds,
      ended_reason: row.ended_reason,
    })
    .select("*")
    .maybeSingle();

  if (error) {
    console.warn("[callService] createCallLog error:", error.message);
    return row;
  }
  return (data as CallLogRow) || row;
}

export async function updateCallLog(id: string, patch: Partial<CallLogRow>): Promise<void> {
  if (!isSupabaseConfigured) {
    demoUpdateCallLog(id, patch);
    return;
  }
  const safePatch: Record<string, unknown> = {};
  if (patch.status !== undefined) safePatch.status = patch.status;
  if (patch.answered_at !== undefined) safePatch.answered_at = patch.answered_at;
  if (patch.ended_at !== undefined) safePatch.ended_at = patch.ended_at;
  if (patch.duration_seconds !== undefined) safePatch.duration_seconds = patch.duration_seconds;
  if (patch.ended_reason !== undefined) safePatch.ended_reason = patch.ended_reason;
  if (Object.keys(safePatch).length === 0) return;

  const { error } = await (supabase as any)
    .from("call_logs")
    .update(safePatch)
    .eq("id", id);

  if (error) {
    console.warn("[callService] updateCallLog error:", error.message);
  }
}

export async function deleteCallLog(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    demoDeleteCallLog(id);
    return;
  }
  await (supabase as any).from("call_logs").delete().eq("id", id);
}

export function subscribeCallLogs(
  currentUserId: string,
  onChange: () => void
): () => void {
  if (!isSupabaseConfigured) {
    return subscribeDemoStore(onChange);
  }
  const channel = supabase
    .channel(`syroo-call-logs:${currentUserId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "call_logs", filter: `caller_id=eq.${currentUserId}` },
      () => onChange()
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "call_logs", filter: `callee_id=eq.${currentUserId}` },
      () => onChange()
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}
