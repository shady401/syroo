import { supabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import { getDefaultCatalogConfigs, getDefaultDailyChallenges } from "./catalog";
import type {
  GameCatalogConfig,
  GameDailyChallenge,
  GameErrorLog,
  GameId,
  GameMatchRecord,
  GamePlayerStats,
  GameRoomRow,
  GameSignalPayload,
} from "./types";

const LOCAL_STORE_KEY = "syroo_games_store_v1";
const LOCAL_BC_NAME = "syroo_games_hub_v1";
const LOCAL_CHANGE_EVENT = "syroo-games-local-changed";

interface LocalGamesStore {
  catalog: Record<GameId, GameCatalogConfig>;
  rooms: GameRoomRow[];
  matches: GameMatchRecord[];
  stats: GamePlayerStats[];
  challenges: GameDailyChallenge[];
  errorLogs: GameErrorLog[];
}

function loadLocalStore(): LocalGamesStore {
  const defaults: LocalGamesStore = {
    catalog: getDefaultCatalogConfigs(),
    rooms: [],
    matches: [],
    stats: [],
    challenges: getDefaultDailyChallenges(),
    errorLogs: [],
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<LocalGamesStore>;
    return {
      catalog: { ...defaults.catalog, ...(parsed.catalog || {}) },
      rooms: Array.isArray(parsed.rooms) ? parsed.rooms : [],
      matches: Array.isArray(parsed.matches) ? parsed.matches : [],
      stats: Array.isArray(parsed.stats) ? parsed.stats : [],
      challenges: Array.isArray(parsed.challenges) ? parsed.challenges : defaults.challenges,
      errorLogs: Array.isArray(parsed.errorLogs) ? parsed.errorLogs : [],
    };
  } catch {
    return defaults;
  }
}

function saveLocalStore(store: LocalGamesStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
  } catch {
    // ignore quota errors
  }
}

let localBc: BroadcastChannel | null = null;
function getLocalBc(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") return null;
  if (!localBc) localBc = new BroadcastChannel(LOCAL_BC_NAME);
  return localBc;
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

type SignalListener = {
  userId: string;
  onSignal: (signal: GameSignalPayload) => void;
};

let sharedLobbyChannel: ReturnType<typeof supabase.channel> | null = null;
let sharedChannelReady: Promise<void> | null = null;
const signalListeners = new Set<SignalListener>();

function ensureSharedLobbyChannel() {
  if (sharedLobbyChannel && sharedChannelReady) {
    return { channel: sharedLobbyChannel, ready: sharedChannelReady };
  }
  const ch = supabase.channel("syroo-games-lobby", {
    config: { broadcast: { self: false, ack: false } },
  });
  ch.on("broadcast", { event: "game_signal" }, ({ payload }) => {
    const data = payload as GameSignalPayload | null;
    if (!data || !data.kind) return;
    signalListeners.forEach((listener) => {
      if (data.fromUserId === listener.userId) return;
      if (data.toUserId && data.toUserId !== listener.userId) return;
      listener.onSignal(data);
    });
  });

  sharedLobbyChannel = ch;
  sharedChannelReady = new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const t = setTimeout(done, 2500);
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        clearTimeout(t);
        done();
      }
    });
  });
  return { channel: sharedLobbyChannel, ready: sharedChannelReady };
}

export function subscribeGameSignals(
  currentUserId: string,
  onSignal: (signal: GameSignalPayload) => void
): () => void {
  if (!isSupabaseConfigured) {
    const bc = getLocalBc();
    const onMsg = (ev: MessageEvent) => {
      const data = ev.data as GameSignalPayload | null;
      if (!data || !data.kind) return;
      if (data.fromUserId === currentUserId) return;
      if (data.toUserId && data.toUserId !== currentUserId) return;
      onSignal(data);
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === LOCAL_STORE_KEY) {
        onSignal({
          kind: "catalog_updated",
          fromUserId: "__storage__",
          sentAt: new Date().toISOString(),
        });
      }
    };
    bc?.addEventListener("message", onMsg);
    window.addEventListener("storage", onStorage);
    return () => {
      bc?.removeEventListener("message", onMsg);
      window.removeEventListener("storage", onStorage);
    };
  }

  const listener: SignalListener = { userId: currentUserId, onSignal };
  signalListeners.add(listener);
  ensureSharedLobbyChannel();

  return () => {
    signalListeners.delete(listener);
    if (signalListeners.size === 0 && sharedLobbyChannel) {
      const old = sharedLobbyChannel;
      sharedLobbyChannel = null;
      sharedChannelReady = null;
      void supabase.removeChannel(old);
    }
  };
}

export async function broadcastGameSignal(signal: GameSignalPayload): Promise<void> {
  if (!isSupabaseConfigured) {
    getLocalBc()?.postMessage(signal);
    return;
  }
  const { channel, ready } = ensureSharedLobbyChannel();
  await ready;
  try {
    await channel.send({ type: "broadcast", event: "game_signal", payload: signal });
  } catch (err) {
    console.warn("[gamesService] broadcastGameSignal:", err);
  }
}

export async function fetchGamesSnapshot(): Promise<LocalGamesStore> {
  if (!isSupabaseConfigured) {
    return loadLocalStore();
  }
  const defaults = getDefaultCatalogConfigs();
  const [catRes, roomsRes, matchesRes, statsRes, chRes, errRes] = await Promise.allSettled([
    (supabase as any).from("game_catalog").select("*"),
    (supabase as any).from("game_rooms").select("*").order("updated_at", { ascending: false }).limit(80),
    (supabase as any).from("game_matches").select("*").order("created_at", { ascending: false }).limit(120),
    (supabase as any).from("game_player_stats").select("*"),
    (supabase as any).from("game_daily_challenges").select("*").order("created_at", { ascending: false }).limit(20),
    (supabase as any).from("game_error_logs").select("*").order("created_at", { ascending: false }).limit(50),
  ]);

  const catalog = { ...defaults };
  if (catRes.status === "fulfilled" && Array.isArray(catRes.value.data)) {
    for (const row of catRes.value.data as GameCatalogConfig[]) {
      catalog[row.game_id] = row;
    }
  }

  return {
    catalog,
    rooms: roomsRes.status === "fulfilled" && Array.isArray(roomsRes.value.data) ? roomsRes.value.data : [],
    matches: matchesRes.status === "fulfilled" && Array.isArray(matchesRes.value.data) ? matchesRes.value.data : [],
    stats: statsRes.status === "fulfilled" && Array.isArray(statsRes.value.data) ? statsRes.value.data : [],
    challenges:
      chRes.status === "fulfilled" && Array.isArray(chRes.value.data) && chRes.value.data.length > 0
        ? chRes.value.data
        : getDefaultDailyChallenges(),
    errorLogs: errRes.status === "fulfilled" && Array.isArray(errRes.value.data) ? errRes.value.data : [],
  };
}

export async function fetchGameRoomById(roomId: string): Promise<GameRoomRow | null> {
  if (!isSupabaseConfigured) {
    return loadLocalStore().rooms.find((r) => r.id === roomId) || null;
  }
  const { data, error } = await (supabase as any)
    .from("game_rooms")
    .select("*")
    .eq("id", roomId)
    .maybeSingle();
  if (error) {
    console.warn("[gamesService] fetchGameRoomById:", error.message);
    return null;
  }
  return (data as GameRoomRow) || null;
}

export async function fetchGameRoomByCode(roomCode: string): Promise<GameRoomRow | null> {
  const normalized = roomCode.trim().toUpperCase();
  if (!normalized) return null;
  if (!isSupabaseConfigured) {
    return loadLocalStore().rooms.find((r) => r.room_code.toUpperCase() === normalized) || null;
  }
  const { data, error } = await (supabase as any)
    .from("game_rooms")
    .select("*")
    .eq("room_code", normalized)
    .maybeSingle();
  if (error) {
    console.warn("[gamesService] fetchGameRoomByCode:", error.message);
    return null;
  }
  return (data as GameRoomRow) || null;
}

function sanitizeRoomForDb(room: GameRoomRow): GameRoomRow {
  return {
    ...room,
    conversation_id: isUuid(room.conversation_id) ? room.conversation_id : null,
  };
}

export async function createGameRoom(room: GameRoomRow): Promise<{ room: GameRoomRow; persisted: boolean }> {
  const sanitized = sanitizeRoomForDb(room);
  if (!isSupabaseConfigured) {
    const saved = await upsertGameRoomLocal(sanitized);
    return { room: saved, persisted: true };
  }
  const { data, error } = await (supabase as any)
    .from("game_rooms")
    .insert(sanitized)
    .select("*")
    .maybeSingle();
  if (error) {
    console.warn("[gamesService] createGameRoom:", error.message);
    return { room: sanitized, persisted: false };
  }
  return { room: (data as GameRoomRow) || sanitized, persisted: true };
}

export async function updateGameRoom(room: GameRoomRow): Promise<{ room: GameRoomRow; persisted: boolean }> {
  const sanitized = sanitizeRoomForDb(room);
  if (!isSupabaseConfigured) {
    const saved = await upsertGameRoomLocal(sanitized);
    return { room: saved, persisted: true };
  }
  const { id, created_at: _createdAt, ...patch } = sanitized;
  const { data, error } = await (supabase as any)
    .from("game_rooms")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) {
    console.warn("[gamesService] updateGameRoom:", error.message);
    return { room: sanitized, persisted: false };
  }
  if (!data) {
    // Row may not exist yet if initial insert failed (e.g., transient error or pending migration)
    return { room: sanitized, persisted: false };
  }
  return { room: data as GameRoomRow, persisted: true };
}

async function upsertGameRoomLocal(room: GameRoomRow): Promise<GameRoomRow> {
  const store = loadLocalStore();
  const idx = store.rooms.findIndex((r) => r.id === room.id);
  if (idx === -1) store.rooms.unshift(room);
  else store.rooms[idx] = room;
  // Keep last 80 rooms
  store.rooms = store.rooms.slice(0, 80);
  saveLocalStore(store);
  return room;
}

export async function upsertGameRoom(room: GameRoomRow): Promise<GameRoomRow> {
  const sanitized = sanitizeRoomForDb(room);
  if (!isSupabaseConfigured) {
    return upsertGameRoomLocal(sanitized);
  }
  const res = await updateGameRoom(sanitized);
  if (res.persisted) return res.room;
  const created = await createGameRoom(sanitized);
  return created.room;
}

export async function saveGameMatch(match: GameMatchRecord): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    if (!store.matches.some((m) => m.id === match.id)) {
      store.matches.unshift(match);
      store.matches = store.matches.slice(0, 150);
    }
    saveLocalStore(store);
    return;
  }
  try {
    await (supabase as any).from("game_matches").insert(match);
  } catch {
    // ignore non-fatal history log failures
  }
}

export async function recordPlayerStats(
  userId: string,
  gameId: GameId,
  result: "win" | "loss" | "draw",
  scoreDelta: number
): Promise<GamePlayerStats> {
  const nowIso = new Date().toISOString();
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    let row = store.stats.find((s) => s.user_id === userId && s.game_id === gameId);
    if (!row) {
      row = {
        user_id: userId,
        game_id: gameId,
        wins: 0,
        losses: 0,
        draws: 0,
        matches_played: 0,
        total_score: 0,
        current_streak: 0,
        best_streak: 0,
        is_favorite: false,
        last_played_at: nowIso,
      };
      store.stats.push(row);
    }
    row.matches_played += 1;
    row.total_score += Math.max(0, Math.round(scoreDelta));
    if (result === "win") {
      row.wins += 1;
      row.current_streak += 1;
      row.best_streak = Math.max(row.best_streak, row.current_streak);
    } else if (result === "loss") {
      row.losses += 1;
      row.current_streak = 0;
    } else {
      row.draws += 1;
    }
    row.last_played_at = nowIso;
    saveLocalStore(store);
    return { ...row };
  }

  const { data: existing } = await (supabase as any)
    .from("game_player_stats")
    .select("*")
    .eq("user_id", userId)
    .eq("game_id", gameId)
    .maybeSingle();

  const curStreak = result === "win" ? (existing?.current_streak || 0) + 1 : result === "loss" ? 0 : existing?.current_streak || 0;
  const next: GamePlayerStats = {
    user_id: userId,
    game_id: gameId,
    wins: (existing?.wins || 0) + (result === "win" ? 1 : 0),
    losses: (existing?.losses || 0) + (result === "loss" ? 1 : 0),
    draws: (existing?.draws || 0) + (result === "draw" ? 1 : 0),
    matches_played: (existing?.matches_played || 0) + 1,
    total_score: (existing?.total_score || 0) + Math.max(0, Math.round(scoreDelta)),
    current_streak: curStreak,
    best_streak: Math.max(existing?.best_streak || 0, curStreak),
    is_favorite: Boolean(existing?.is_favorite),
    last_played_at: nowIso,
  };
  await (supabase as any).from("game_player_stats").upsert(next, { onConflict: "user_id,game_id" });
  return next;
}

export async function toggleFavoriteGame(userId: string, gameId: GameId): Promise<boolean> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    let row = store.stats.find((s) => s.user_id === userId && s.game_id === gameId);
    if (!row) {
      row = {
        user_id: userId,
        game_id: gameId,
        wins: 0,
        losses: 0,
        draws: 0,
        matches_played: 0,
        total_score: 0,
        current_streak: 0,
        best_streak: 0,
        is_favorite: true,
        last_played_at: null,
      };
      store.stats.push(row);
    } else {
      row.is_favorite = !row.is_favorite;
    }
    saveLocalStore(store);
    return row.is_favorite;
  }

  const { data: existing } = await (supabase as any)
    .from("game_player_stats")
    .select("*")
    .eq("user_id", userId)
    .eq("game_id", gameId)
    .maybeSingle();

  const nextFav = !existing?.is_favorite;
  await (supabase as any).from("game_player_stats").upsert(
    {
      user_id: userId,
      game_id: gameId,
      wins: existing?.wins || 0,
      losses: existing?.losses || 0,
      draws: existing?.draws || 0,
      matches_played: existing?.matches_played || 0,
      total_score: existing?.total_score || 0,
      current_streak: existing?.current_streak || 0,
      best_streak: existing?.best_streak || 0,
      is_favorite: nextFav,
      last_played_at: existing?.last_played_at || null,
    },
    { onConflict: "user_id,game_id" }
  );
  return nextFav;
}

export async function saveCatalogConfig(cfg: GameCatalogConfig): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    store.catalog[cfg.game_id] = { ...cfg, updated_at: new Date().toISOString() };
    saveLocalStore(store);
    return;
  }
  await (supabase as any).from("game_catalog").upsert(cfg, { onConflict: "game_id" });
}

export async function saveDailyChallenge(challenge: GameDailyChallenge): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    const idx = store.challenges.findIndex((c) => c.id === challenge.id);
    if (idx === -1) store.challenges.unshift(challenge);
    else store.challenges[idx] = challenge;
    saveLocalStore(store);
    return;
  }
  await (supabase as any).from("game_daily_challenges").upsert(challenge, { onConflict: "id" });
}

export async function deleteDailyChallenge(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    store.challenges = store.challenges.filter((c) => c.id !== id);
    saveLocalStore(store);
    return;
  }
  await (supabase as any).from("game_daily_challenges").delete().eq("id", id);
}

export async function logGameError(entry: Omit<GameErrorLog, "id" | "created_at">): Promise<void> {
  const full: GameErrorLog = {
    ...entry,
    id: crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    store.errorLogs.unshift(full);
    store.errorLogs = store.errorLogs.slice(0, 60);
    saveLocalStore(store);
    return;
  }
  try {
    await (supabase as any).from("game_error_logs").insert(full);
  } catch {
    // ignore non-fatal error log failures
  }
}

export async function clearGameErrors(): Promise<void> {
  if (!isSupabaseConfigured) {
    const store = loadLocalStore();
    store.errorLogs = [];
    saveLocalStore(store);
    return;
  }
  await (supabase as any).from("game_error_logs").delete().neq("id", "00000000-0000-0000-0000-000000000000");
}

export function subscribeLocalGamesStore(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = () => onChange();
  window.addEventListener(LOCAL_CHANGE_EVENT, onEvent);
  return () => window.removeEventListener(LOCAL_CHANGE_EVENT, onEvent);
}
