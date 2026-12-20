import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import type { UserProfile } from "@/components/chat/types";
import { demoInsertMessage, loadDemoStore } from "@/lib/demoStore";
import { encrypt } from "@/lib/crypto";
import { GLOBAL_CONVERSATION_ID } from "@/lib/chatLogic";
import { showAppNotification } from "@/lib/notifications";
import { useToast } from "@/hooks/use-toast";
import {
  GAME_MAP,
  buildRoomFromInvite,
  encodeGameInviteMessage,
  generateRoomCode,
  getDefaultCatalogConfigs,
} from "@/lib/games/catalog";
import { applyGameAction, initGameState } from "@/lib/games/engines";
import { gameSound } from "@/lib/games/sound";
import {
  broadcastGameSignal,
  clearGameErrors,
  createGameRoom,
  deleteDailyChallenge,
  fetchGameRoomByCode,
  fetchGameRoomById,
  fetchGamesSnapshot,
  isUuid,
  logGameError,
  recordPlayerStats,
  saveCatalogConfig,
  saveDailyChallenge,
  saveGameMatch,
  subscribeGameSignals,
  subscribeLocalGamesStore,
  toggleFavoriteGame,
  updateGameRoom,
} from "@/lib/games/service";
import type {
  GameActionPayload,
  GameCatalogConfig,
  GameDailyChallenge,
  GameErrorLog,
  GameId,
  GameInviteMessageMeta,
  GameMatchRecord,
  GamePlayerStats,
  GameRoomRow,
  GameSignalPayload,
} from "@/lib/games/types";

interface CreateRoomParams {
  gameId: GameId;
  conversationKey: string;
  conversationDbId?: string | null;
  maxPlayers?: number;
  targetUserId?: string;
  postChatInvite?: boolean;
}

interface GamesContextValue {
  catalog: Record<GameId, GameCatalogConfig>;
  rooms: GameRoomRow[];
  matches: GameMatchRecord[];
  stats: GamePlayerStats[];
  challenges: GameDailyChallenge[];
  errorLogs: GameErrorLog[];
  profilesById: Record<string, UserProfile>;
  activeRoom: GameRoomRow | null;
  isRoomOpen: boolean;
  pendingInvite: GameInviteMessageMeta | null;
  isSoundMuted: boolean;
  toggleSoundMute: () => void;
  refreshAll: () => Promise<void>;
  openRoom: (roomId: string) => void;
  closeRoomOverlay: () => void;
  createRoom: (params: CreateRoomParams) => Promise<GameRoomRow | null>;
  joinRoom: (roomId: string, asSpectator?: boolean, fallbackInvite?: GameInviteMessageMeta) => Promise<boolean>;
  joinRoomByCode: (code: string) => Promise<boolean>;
  leaveRoom: (roomId?: string) => Promise<void>;
  toggleReady: () => Promise<void>;
  startActiveRoom: () => Promise<void>;
  dispatchAction: (action: GameActionPayload) => Promise<{ ok: boolean; error?: string }>;
  broadcastDrawStroke: (stroke: NonNullable<GameSignalPayload["stroke"]>) => void;
  lastRemoteStroke: { roomId: string; stroke: NonNullable<GameSignalPayload["stroke"]>; seq: number } | null;
  rematchActiveRoom: () => Promise<void>;
  acceptPendingInvite: () => Promise<void>;
  declinePendingInvite: () => void;
  toggleFavorite: (gameId: GameId) => Promise<void>;
  // Admin actions
  adminUpdateCatalog: (cfg: GameCatalogConfig) => Promise<void>;
  adminEndRoom: (roomId: string) => Promise<void>;
  adminSaveChallenge: (ch: GameDailyChallenge) => Promise<void>;
  adminDeleteChallenge: (id: string) => Promise<void>;
  adminClearErrors: () => Promise<void>;
}

const GamesContext = createContext<GamesContextValue | null>(null);

export const GamesProvider = ({ children }: { children: ReactNode }) => {
  const { profile } = useAuth();
  const { toast } = useToast();
  const userId = profile?.id ?? null;

  const [catalog, setCatalog] = useState<Record<GameId, GameCatalogConfig>>(getDefaultCatalogConfigs);
  const [rooms, setRooms] = useState<GameRoomRow[]>([]);
  const [matches, setMatches] = useState<GameMatchRecord[]>([]);
  const [stats, setStats] = useState<GamePlayerStats[]>([]);
  const [challenges, setChallenges] = useState<GameDailyChallenge[]>([]);
  const [errorLogs, setErrorLogs] = useState<GameErrorLog[]>([]);
  const [profilesById, setProfilesById] = useState<Record<string, UserProfile>>({});

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [isRoomOpen, setIsRoomOpen] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<GameInviteMessageMeta | null>(null);
  const [isSoundMuted, setIsSoundMuted] = useState(() => gameSound.isMuted());
  const [lastRemoteStroke, setLastRemoteStroke] = useState<{
    roomId: string;
    stroke: NonNullable<GameSignalPayload["stroke"]>;
    seq: number;
  } | null>(null);

  const strokeSeqRef = useRef(0);
  const recordedMatchIdsRef = useRef<Set<string>>(new Set());
  const roomsRef = useRef<GameRoomRow[]>([]);
  useEffect(() => {
    roomsRef.current = rooms;
  }, [rooms]);

  const activeRoom = useMemo(
    () => (activeRoomId ? rooms.find((r) => r.id === activeRoomId) || null : null),
    [activeRoomId, rooms]
  );

  const refreshProfiles = useCallback(async () => {
    if (!userId) return;
    if (!isSupabaseConfigured) {
      const store = loadDemoStore();
      const map: Record<string, UserProfile> = {};
      for (const p of store.profiles) map[p.id] = p;
      setProfilesById(map);
      return;
    }
    const { data } = await supabase.from("profiles").select("*");
    if (Array.isArray(data)) {
      const map: Record<string, UserProfile> = {};
      for (const p of data as UserProfile[]) map[p.id] = p;
      setProfilesById(map);
    }
  }, [userId]);

  const refreshAll = useCallback(async () => {
    if (!userId) return;
    const snap = await fetchGamesSnapshot();
    setCatalog(snap.catalog);
    setRooms(snap.rooms);
    setMatches(snap.matches);
    setStats(snap.stats);
    setChallenges(snap.challenges);
    setErrorLogs(snap.errorLogs);
    await refreshProfiles();
  }, [refreshProfiles, userId]);

  useEffect(() => {
    if (!userId) return;
    void refreshAll();
    const unsubLocal = subscribeLocalGamesStore(() => {
      void refreshAll();
    });
    const unsubSig = subscribeGameSignals(userId, (sig) => {
      if (sig.kind === "room_updated" && sig.room) {
        setRooms((prev) => {
          const idx = prev.findIndex((r) => r.id === sig.room!.id);
          if (idx === -1) return [sig.room!, ...prev];
          const copy = prev.slice();
          copy[idx] = sig.room!;
          return copy;
        });
      } else if (sig.kind === "room_request" && sig.roomId) {
        const localRoom = roomsRef.current.find((r) => r.id === sig.roomId);
        if (localRoom && (localRoom.host_id === userId || localRoom.player_ids.includes(userId))) {
          void broadcastGameSignal({
            kind: "room_updated",
            roomId: localRoom.id,
            conversationKey: localRoom.conversation_key,
            gameId: localRoom.game_id,
            fromUserId: userId,
            toUserId: sig.fromUserId,
            room: localRoom,
            sentAt: new Date().toISOString(),
          });
        }
      } else if (sig.kind === "room_closed" && sig.roomId) {
        setRooms((prev) =>
          prev.map((r) => (r.id === sig.roomId ? { ...r, status: "cancelled" } : r))
        );
      } else if (sig.kind === "game_invite" && sig.invite) {
        const hydrated = sig.room || buildRoomFromInvite(sig.invite, isUuid);
        setRooms((prev) => {
          const idx = prev.findIndex((r) => r.id === hydrated.id);
          if (idx === -1) return [hydrated, ...prev];
          const copy = prev.slice();
          copy[idx] = sig.room ? sig.room : copy[idx];
          return copy;
        });
        setPendingInvite(sig.invite);
        gameSound.playInvite();
        if (document.visibilityState !== "visible" || !document.hasFocus()) {
          showAppNotification({
            title: `${sig.invite.hostName} invited you to ${sig.invite.gameTitle}`,
            body:
              sig.invite.mode === "duel"
                ? "Tap to accept the 1v1 challenge on Syroo."
                : "Tap to join the group game lobby on Syroo.",
            tag: `syroo-game-invite-${sig.invite.roomId}`,
          });
        }
      } else if (sig.kind === "draw_stroke" && sig.roomId && sig.stroke) {
        strokeSeqRef.current += 1;
        setLastRemoteStroke({ roomId: sig.roomId, stroke: sig.stroke, seq: strokeSeqRef.current });
      } else if (sig.kind === "catalog_updated") {
        void refreshAll();
      }
    });

    return () => {
      unsubLocal();
      unsubSig();
    };
  }, [refreshAll, userId]);

  // Also subscribe to Supabase postgres_changes when live
  useEffect(() => {
    if (!userId || !isSupabaseConfigured) return;
    const ch = supabase
      .channel("syroo-games-db-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "game_rooms" }, () => {
        void refreshAll();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "game_catalog" }, () => {
        void refreshAll();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [refreshAll, userId]);

  const postChatInviteMessage = useCallback(
    async (meta: GameInviteMessageMeta, conversationDbId?: string | null) => {
      if (!profile) return;
      const encoded = encodeGameInviteMessage(meta);
      if (!isSupabaseConfigured) {
        demoInsertMessage({
          id: crypto.randomUUID(),
          sender_id: profile.id,
          content: encoded,
          image_url: null,
          file_type: "game_invite",
          reply_to_id: null,
          conversation_id:
            meta.conversationKey === GLOBAL_CONVERSATION_ID
              ? null
              : conversationDbId ?? meta.conversationKey,
          group_id: null,
          created_at: new Date().toISOString(),
          edited_at: null,
          seen_at: null,
          viewed_at: null,
          is_spoiler: false,
          is_view_once: false,
        });
        return;
      }
      const enc = await encrypt(encoded);
      const rawConvId =
        meta.conversationKey === GLOBAL_CONVERSATION_ID
          ? null
          : conversationDbId ?? meta.conversationKey;
      await (supabase.from("messages") as any).insert({
        sender_id: profile.id,
        content: enc,
        image_url: null,
        file_type: "game_invite",
        reply_to_id: null,
        conversation_id: isUuid(rawConvId) ? rawConvId : null,
      });
    },
    [profile]
  );

  const toggleSoundMute = useCallback(() => {
    const next = !isSoundMuted;
    gameSound.setMuted(next);
    setIsSoundMuted(next);
  }, [isSoundMuted]);

  const openRoom = useCallback((roomId: string) => {
    setActiveRoomId(roomId);
    setIsRoomOpen(true);
  }, []);

  const closeRoomOverlay = useCallback(() => {
    setIsRoomOpen(false);
  }, []);

  const createRoom = useCallback(
    async ({
      gameId,
      conversationKey,
      conversationDbId,
      maxPlayers,
      targetUserId,
      postChatInvite = true,
    }: CreateRoomParams): Promise<GameRoomRow | null> => {
      if (!profile) {
        toast({ title: "Sign in to play games.", variant: "destructive" });
        return null;
      }
      const def = GAME_MAP[gameId];
      const cfg = catalog[gameId];
      if (!def || (cfg && !cfg.is_enabled)) {
        toast({ title: "This game is currently disabled by an admin.", variant: "destructive" });
        return null;
      }
      const minP = cfg?.min_players ?? def.minPlayers;
      const maxP = Math.max(minP, Math.min(maxPlayers ?? cfg?.max_players ?? def.defaultPlayers, cfg?.max_players ?? def.maxPlayers));
      const nowIso = new Date().toISOString();
      const rawConvId =
        conversationKey === GLOBAL_CONVERSATION_ID ? null : conversationDbId ?? conversationKey;
      const room: GameRoomRow = {
        id: crypto.randomUUID(),
        room_code: generateRoomCode(),
        game_id: gameId,
        mode: def.category,
        conversation_key: conversationKey,
        conversation_id: isUuid(rawConvId) ? rawConvId : null,
        host_id: profile.id,
        status: "lobby",
        min_players: minP,
        max_players: maxP,
        allow_spectators: def.supportsSpectators,
        player_ids: [profile.id],
        spectator_ids: [],
        ready_ids: [profile.id],
        winner_ids: [],
        scores: { [profile.id]: 0 },
        state: {},
        settings: targetUserId ? { targetUserId } : {},
        created_at: nowIso,
        started_at: null,
        finished_at: null,
        updated_at: nowIso,
      };

      const { room: saved } = await createGameRoom(room);
      setRooms((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      setActiveRoomId(saved.id);
      setIsRoomOpen(true);

      const invite: GameInviteMessageMeta = {
        roomId: saved.id,
        roomCode: saved.room_code,
        gameId,
        gameTitle: def.title,
        mode: def.category,
        hostId: profile.id,
        hostName: profile.full_name || profile.username,
        maxPlayers: maxP,
        conversationKey,
        targetUserId,
      };

      if (postChatInvite) {
        void postChatInviteMessage(invite, conversationDbId).catch(() => {});
      }

      void broadcastGameSignal({
        kind: "room_updated",
        roomId: saved.id,
        conversationKey,
        gameId,
        fromUserId: profile.id,
        room: saved,
        sentAt: nowIso,
      });

      void broadcastGameSignal({
        kind: "game_invite",
        roomId: saved.id,
        conversationKey,
        gameId,
        fromUserId: profile.id,
        toUserId: targetUserId,
        room: saved,
        invite,
        sentAt: nowIso,
      });

      gameSound.playInvite();
      return saved;
    },
    [catalog, postChatInviteMessage, profile, toast]
  );

  const joinRoom = useCallback(
    async (
      roomId: string,
      asSpectator = false,
      fallbackInvite?: GameInviteMessageMeta
    ): Promise<boolean> => {
      if (!profile) return false;
      let target = roomsRef.current.find((r) => r.id === roomId) || null;
      if (!target) {
        target = await fetchGameRoomById(roomId);
        if (target) {
          setRooms((prev) => [target!, ...prev.filter((r) => r.id !== target!.id)]);
        }
      }
      if (!target && fallbackInvite) {
        target = await fetchGameRoomByCode(fallbackInvite.roomCode);
        if (target) {
          setRooms((prev) => [target!, ...prev.filter((r) => r.id !== target!.id)]);
        }
      }
      if (!target) {
        const snap = await fetchGamesSnapshot();
        setRooms(snap.rooms);
        target = snap.rooms.find((r) => r.id === roomId) || null;
      }
      if (!target && fallbackInvite) {
        // Hydrate lobby from invite metadata so joins succeed even across transient lag or pending migrations
        target = buildRoomFromInvite(fallbackInvite, isUuid);
        setRooms((prev) => [target!, ...prev.filter((r) => r.id !== target!.id)]);
      }
      if (!target || target.status === "cancelled") {
        toast({ title: "Game room is no longer available.", variant: "destructive" });
        return false;
      }

      let next: GameRoomRow = target;
      const alreadyPlayer = target.player_ids.includes(profile.id);
      const alreadySpec = target.spectator_ids.includes(profile.id);

      if (!alreadyPlayer && !alreadySpec) {
        if (asSpectator || target.status !== "lobby" || target.player_ids.length >= target.max_players) {
          if (!target.allow_spectators) {
            toast({ title: "Room is full and spectators are disabled.", variant: "destructive" });
            return false;
          }
          next = {
            ...target,
            spectator_ids: [...target.spectator_ids, profile.id],
            updated_at: new Date().toISOString(),
          };
        } else {
          next = {
            ...target,
            player_ids: [...target.player_ids, profile.id],
            ready_ids: target.ready_ids.includes(profile.id) ? target.ready_ids : [...target.ready_ids, profile.id],
            scores: { ...target.scores, [profile.id]: target.scores[profile.id] || 0 },
            updated_at: new Date().toISOString(),
          };
        }
        const upd = await updateGameRoom(next);
        if (upd.persisted) next = upd.room;
        setRooms((prev) => [next, ...prev.filter((r) => r.id !== next.id)]);
        void broadcastGameSignal({
          kind: "room_updated",
          roomId: next.id,
          conversationKey: next.conversation_key,
          gameId: next.game_id,
          fromUserId: profile.id,
          room: next,
          sentAt: next.updated_at,
        });
      }

      // Ask host/players for latest live state in case this client hydrated from fallback invite metadata
      void broadcastGameSignal({
        kind: "room_request",
        roomId: next.id,
        fromUserId: profile.id,
        sentAt: new Date().toISOString(),
      });

      setActiveRoomId(next.id);
      setIsRoomOpen(true);
      setPendingInvite((prev) => (prev?.roomId === next.id ? null : prev));
      gameSound.playMove();
      return true;
    },
    [profile, toast]
  );

  const joinRoomByCode = useCallback(
    async (code: string): Promise<boolean> => {
      const normalized = code.trim().toUpperCase();
      if (!normalized) return false;
      let match = roomsRef.current.find((r) => r.room_code.toUpperCase() === normalized) || null;
      if (!match) {
        match = await fetchGameRoomByCode(normalized);
      }
      if (!match) {
        const snap = await fetchGamesSnapshot();
        setRooms(snap.rooms);
        match = snap.rooms.find((r) => r.room_code.toUpperCase() === normalized) || null;
      }
      if (!match) {
        toast({ title: `No active room found for code ${normalized}.`, variant: "destructive" });
        return false;
      }
      return joinRoom(match.id);
    },
    [joinRoom, toast]
  );

  const leaveRoom = useCallback(
    async (roomId?: string) => {
      if (!profile) return;
      const targetId = roomId || activeRoomId;
      if (!targetId) return;
      const room = rooms.find((r) => r.id === targetId);
      if (room) {
        const nextPlayers = room.player_ids.filter((id) => id !== profile.id);
        const nextSpecs = room.spectator_ids.filter((id) => id !== profile.id);
        const nextReady = room.ready_ids.filter((id) => id !== profile.id);
        const shouldCancel = nextPlayers.length === 0 || (room.mode === "duel" && room.status === "lobby" && room.host_id === profile.id);
        const updated: GameRoomRow = {
          ...room,
          player_ids: nextPlayers,
          spectator_ids: nextSpecs,
          ready_ids: nextReady,
          host_id: room.host_id === profile.id && nextPlayers[0] ? nextPlayers[0] : room.host_id,
          status: shouldCancel ? "cancelled" : room.status,
          updated_at: new Date().toISOString(),
        };
        await updateGameRoom(updated);
        setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        void broadcastGameSignal({
          kind: "room_updated",
          roomId: updated.id,
          fromUserId: profile.id,
          room: updated,
          sentAt: updated.updated_at,
        });
      }
      if (targetId === activeRoomId) {
        setIsRoomOpen(false);
        setActiveRoomId(null);
      }
    },
    [activeRoomId, profile, rooms]
  );

  const toggleReady = useCallback(async () => {
    if (!profile || !activeRoom || activeRoom.status !== "lobby") return;
    const isReady = activeRoom.ready_ids.includes(profile.id);
    const updated: GameRoomRow = {
      ...activeRoom,
      ready_ids: isReady
        ? activeRoom.ready_ids.filter((id) => id !== profile.id)
        : [...activeRoom.ready_ids, profile.id],
      updated_at: new Date().toISOString(),
    };
    await updateGameRoom(updated);
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    void broadcastGameSignal({
      kind: "room_updated",
      roomId: updated.id,
      fromUserId: profile.id,
      room: updated,
      sentAt: updated.updated_at,
    });
  }, [activeRoom, profile]);

  const startActiveRoom = useCallback(async () => {
    if (!profile || !activeRoom) return;
    if (activeRoom.host_id !== profile.id) {
      toast({ title: "Only the host can start the game.", variant: "destructive" });
      return;
    }
    if (activeRoom.player_ids.length < activeRoom.min_players) {
      toast({
        title: `Need at least ${activeRoom.min_players} players to start.`,
        variant: "destructive",
      });
      return;
    }
    const initState = initGameState(activeRoom.game_id, activeRoom.player_ids);
    const initScores: Record<string, number> = {};
    activeRoom.player_ids.forEach((id) => (initScores[id] = 0));
    const nowIso = new Date().toISOString();
    const updated: GameRoomRow = {
      ...activeRoom,
      status: "playing",
      state: initState,
      scores: (initState.scores as Record<string, number>) || initScores,
      winner_ids: [],
      started_at: nowIso,
      finished_at: null,
      updated_at: nowIso,
    };
    await updateGameRoom(updated);
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    void broadcastGameSignal({
      kind: "room_updated",
      roomId: updated.id,
      fromUserId: profile.id,
      room: updated,
      sentAt: nowIso,
    });
    gameSound.playGo();
  }, [activeRoom, profile, toast]);

  const dispatchAction = useCallback(
    async (action: GameActionPayload): Promise<{ ok: boolean; error?: string }> => {
      if (!profile || !activeRoom || activeRoom.status !== "playing") {
        return { ok: false, error: "Game is not currently active." };
      }

      // Server-authoritative move validation when available, with pure engine fallback
      let outcome = applyGameAction(
        activeRoom.game_id,
        activeRoom.state,
        action,
        profile.id,
        activeRoom.player_ids
      );

      if (outcome.ok) {
        try {
          const resp = await fetch("/api/games-move", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              gameId: activeRoom.game_id,
              state: activeRoom.state,
              action,
              playerId: profile.id,
              playerIds: activeRoom.player_ids,
            }),
          });
          if (resp.ok) {
            const serverOutcome = await resp.json();
            if (serverOutcome && typeof serverOutcome.ok === "boolean") {
              outcome = serverOutcome;
            }
          }
        } catch {
          // Offline / preview fallback already validated by shared pure engine
        }
      }

      if (!outcome.ok) {
        gameSound.playError();
        if (outcome.error) toast({ title: outcome.error, variant: "destructive" });
        void logGameError({
          room_id: activeRoom.id,
          game_id: activeRoom.game_id,
          user_id: profile.id,
          error_message: outcome.error || "Invalid move rejected",
        });
        return { ok: false, error: outcome.error };
      }

      const nowIso = new Date().toISOString();
      const updated: GameRoomRow = {
        ...activeRoom,
        state: outcome.nextState,
        scores: outcome.scores || (outcome.nextState.scores as Record<string, number>) || activeRoom.scores,
        status: outcome.finished ? "finished" : "playing",
        winner_ids: outcome.winnerIds ?? activeRoom.winner_ids,
        finished_at: outcome.finished ? nowIso : null,
        updated_at: nowIso,
      };

      await updateGameRoom(updated);
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      void broadcastGameSignal({
        kind: "room_updated",
        roomId: updated.id,
        fromUserId: profile.id,
        room: updated,
        sentAt: nowIso,
      });

      if (outcome.finished) {
        gameSound.playWin();
        const matchKey = `${updated.id}-${updated.started_at || ""}`;
        if (!recordedMatchIdsRef.current.has(matchKey)) {
          recordedMatchIdsRef.current.add(matchKey);
          const durationSec = updated.started_at
            ? Math.max(1, Math.floor((Date.now() - new Date(updated.started_at).getTime()) / 1000))
            : 0;
          const matchRecord: GameMatchRecord = {
            id: crypto.randomUUID(),
            room_id: updated.id,
            game_id: updated.game_id,
            mode: updated.mode,
            conversation_key: updated.conversation_key,
            player_ids: updated.player_ids,
            winner_ids: updated.winner_ids,
            scores: updated.scores,
            summary: outcome.summary || {},
            duration_seconds: durationSec,
            created_at: nowIso,
          };
          await saveGameMatch(matchRecord);
          setMatches((prev) => [matchRecord, ...prev]);

          for (const pid of updated.player_ids) {
            const res =
              updated.winner_ids.length === 0
                ? "draw"
                : updated.winner_ids.includes(pid)
                  ? "win"
                  : "loss";
            await recordPlayerStats(pid, updated.game_id, res, updated.scores[pid] || 0);
          }
          void refreshAll();
        }
      } else {
        gameSound.playMove();
      }

      return { ok: true };
    },
    [activeRoom, profile, refreshAll, toast]
  );

  const broadcastDrawStroke = useCallback(
    (stroke: NonNullable<GameSignalPayload["stroke"]>) => {
      if (!profile || !activeRoom) return;
      void broadcastGameSignal({
        kind: "draw_stroke",
        roomId: activeRoom.id,
        gameId: activeRoom.game_id,
        fromUserId: profile.id,
        stroke,
        sentAt: new Date().toISOString(),
      });
    },
    [activeRoom, profile]
  );

  const rematchActiveRoom = useCallback(async () => {
    if (!profile || !activeRoom) return;
    const initState = initGameState(activeRoom.game_id, activeRoom.player_ids);
    const nowIso = new Date().toISOString();
    const initScores: Record<string, number> = {};
    activeRoom.player_ids.forEach((id) => (initScores[id] = 0));
    const updated: GameRoomRow = {
      ...activeRoom,
      status: "playing",
      state: initState,
      scores: (initState.scores as Record<string, number>) || initScores,
      winner_ids: [],
      started_at: nowIso,
      finished_at: null,
      updated_at: nowIso,
    };
    await updateGameRoom(updated);
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    void broadcastGameSignal({
      kind: "room_updated",
      roomId: updated.id,
      fromUserId: profile.id,
      room: updated,
      sentAt: nowIso,
    });
    gameSound.playGo();
  }, [activeRoom, profile]);

  const acceptPendingInvite = useCallback(async () => {
    if (!pendingInvite) return;
    const invite = pendingInvite;
    setPendingInvite(null);
    await joinRoom(invite.roomId, false, invite);
  }, [joinRoom, pendingInvite]);

  const declinePendingInvite = useCallback(() => {
    if (pendingInvite && profile) {
      void broadcastGameSignal({
        kind: "invite_declined",
        roomId: pendingInvite.roomId,
        fromUserId: profile.id,
        toUserId: pendingInvite.hostId,
        sentAt: new Date().toISOString(),
      });
    }
    setPendingInvite(null);
  }, [pendingInvite, profile]);

  const toggleFavorite = useCallback(
    async (gameId: GameId) => {
      if (!profile) return;
      const fav = await toggleFavoriteGame(profile.id, gameId);
      setStats((prev) => {
        const idx = prev.findIndex((s) => s.user_id === profile.id && s.game_id === gameId);
        if (idx === -1) {
          return [
            ...prev,
            {
              user_id: profile.id,
              game_id: gameId,
              wins: 0,
              losses: 0,
              draws: 0,
              matches_played: 0,
              total_score: 0,
              current_streak: 0,
              best_streak: 0,
              is_favorite: fav,
              last_played_at: null,
            },
          ];
        }
        const copy = prev.slice();
        copy[idx] = { ...copy[idx], is_favorite: fav };
        return copy;
      });
    },
    [profile]
  );

  // Admin actions
  const adminUpdateCatalog = useCallback(
    async (cfg: GameCatalogConfig) => {
      await saveCatalogConfig(cfg);
      setCatalog((prev) => ({ ...prev, [cfg.game_id]: cfg }));
      if (profile) {
        void broadcastGameSignal({
          kind: "catalog_updated",
          fromUserId: profile.id,
          sentAt: new Date().toISOString(),
        });
      }
      toast({ title: `Updated ${cfg.title}` });
    },
    [profile, toast]
  );

  const adminEndRoom = useCallback(
    async (roomId: string) => {
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      const updated: GameRoomRow = {
        ...room,
        status: "cancelled",
        finished_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      await updateGameRoom(updated);
      setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      if (profile) {
        void broadcastGameSignal({
          kind: "room_closed",
          roomId,
          fromUserId: profile.id,
          sentAt: updated.updated_at,
        });
      }
      toast({ title: "Game session ended." });
    },
    [profile, rooms, toast]
  );

  const adminSaveChallenge = useCallback(
    async (ch: GameDailyChallenge) => {
      await saveDailyChallenge(ch);
      setChallenges((prev) => {
        const idx = prev.findIndex((c) => c.id === ch.id);
        if (idx === -1) return [ch, ...prev];
        const copy = prev.slice();
        copy[idx] = ch;
        return copy;
      });
      toast({ title: "Daily challenge saved." });
    },
    [toast]
  );

  const adminDeleteChallenge = useCallback(
    async (id: string) => {
      await deleteDailyChallenge(id);
      setChallenges((prev) => prev.filter((c) => c.id !== id));
      toast({ title: "Challenge removed." });
    },
    [toast]
  );

  const adminClearErrors = useCallback(async () => {
    await clearGameErrors();
    setErrorLogs([]);
    toast({ title: "Game error logs cleared." });
  }, [toast]);

  return (
    <GamesContext.Provider
      value={{
        catalog,
        rooms,
        matches,
        stats,
        challenges,
        errorLogs,
        profilesById,
        activeRoom,
        isRoomOpen,
        pendingInvite,
        isSoundMuted,
        toggleSoundMute,
        refreshAll,
        openRoom,
        closeRoomOverlay,
        createRoom,
        joinRoom,
        joinRoomByCode,
        leaveRoom,
        toggleReady,
        startActiveRoom,
        dispatchAction,
        broadcastDrawStroke,
        lastRemoteStroke,
        rematchActiveRoom,
        acceptPendingInvite,
        declinePendingInvite,
        toggleFavorite,
        adminUpdateCatalog,
        adminEndRoom,
        adminSaveChallenge,
        adminDeleteChallenge,
        adminClearErrors,
      }}
    >
      {children}
    </GamesContext.Provider>
  );
};

export const useGames = () => {
  const ctx = useContext(GamesContext);
  if (!ctx) throw new Error("useGames must be used within a GamesProvider");
  return ctx;
};
