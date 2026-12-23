export type ReportStatus = "open" | "resolved" | "dismissed";

export interface UserBlockRecord {
  blocker_id: string;
  blocked_id: string;
  created_at: string;
}

export interface UserReportRecord {
  id: string;
  reporter_id: string;
  target_user_id: string;
  target_username: string;
  reason: string;
  details: string;
  status: ReportStatus;
  resolved_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  actor_id: string;
  actor_username: string;
  action: string;
  target: string;
  details: string;
  created_at: string;
}

export interface SafetyStoreState {
  blocks: UserBlockRecord[];
  reports: UserReportRecord[];
  auditLogs: AuditLogRecord[];
}

const SAFETY_STORAGE_KEY = "syroo_safety_store_v1";
const SAFETY_BC_NAME = "syroo_safety_sync_v1";
export const SAFETY_EVENT = "syroo-safety-updated";

function createEmptySafetyStore(): SafetyStoreState {
  return { blocks: [], reports: [], auditLogs: [] };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

let safetyChannel: BroadcastChannel | null = null;
function broadcastSafetyUpdate() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SAFETY_EVENT));
  if (typeof BroadcastChannel !== "undefined") {
    try {
      if (!safetyChannel) safetyChannel = new BroadcastChannel(SAFETY_BC_NAME);
      safetyChannel.postMessage({ ts: Date.now() });
    } catch {
      // Ignore BC restrictions
    }
  }
}

export function loadSafetyStore(): SafetyStoreState {
  if (typeof window === "undefined") return createEmptySafetyStore();
  try {
    const raw = window.localStorage.getItem(SAFETY_STORAGE_KEY);
    if (!raw) return createEmptySafetyStore();
    const parsed = JSON.parse(raw) as Partial<SafetyStoreState>;
    return {
      blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
  } catch {
    return createEmptySafetyStore();
  }
}

export function saveSafetyStore(state: SafetyStoreState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SAFETY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
  broadcastSafetyUpdate();
}

export function subscribeSafetyStore(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => onChange();
  window.addEventListener(SAFETY_EVENT, handler);
  let bc: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      bc = new BroadcastChannel(SAFETY_BC_NAME);
      bc.addEventListener("message", handler);
    } catch {
      bc = null;
    }
  }
  return () => {
    window.removeEventListener(SAFETY_EVENT, handler);
    if (bc) {
      bc.removeEventListener("message", handler);
      bc.close();
    }
  };
}

export function isBlockedBetween(
  blocks: UserBlockRecord[],
  userA: string,
  userB: string
): boolean {
  return blocks.some(
    (b) =>
      (b.blocker_id === userA && b.blocked_id === userB) ||
      (b.blocker_id === userB && b.blocked_id === userA)
  );
}

export function getBlockedIdsByUser(blocks: UserBlockRecord[], blockerId: string): string[] {
  return blocks.filter((b) => b.blocker_id === blockerId).map((b) => b.blocked_id);
}

export function toggleUserBlock(blockerId: string, blockedId: string): boolean {
  if (!blockerId || !blockedId || blockerId === blockedId) return false;
  const store = loadSafetyStore();
  const exists = store.blocks.some(
    (b) => b.blocker_id === blockerId && b.blocked_id === blockedId
  );
  const nextBlocks = exists
    ? store.blocks.filter((b) => !(b.blocker_id === blockerId && b.blocked_id === blockedId))
    : [
        ...store.blocks,
        { blocker_id: blockerId, blocked_id: blockedId, created_at: new Date().toISOString() },
      ];
  saveSafetyStore({ ...store, blocks: nextBlocks });
  return !exists;
}

export function submitUserReport(input: {
  reporterId: string;
  targetUserId: string;
  targetUsername: string;
  reason: string;
  details: string;
}): UserReportRecord | { error: string } {
  const reason = input.reason.trim();
  const details = input.details.trim().slice(0, 500);
  if (!input.reporterId || !input.targetUserId) {
    return { error: "Invalid report target." };
  }
  if (input.reporterId === input.targetUserId) {
    return { error: "You cannot report your own account." };
  }
  if (reason.length < 3) {
    return { error: "Select a reason for this report." };
  }

  const now = new Date().toISOString();
  const record: UserReportRecord = {
    id: makeId("rpt"),
    reporter_id: input.reporterId,
    target_user_id: input.targetUserId,
    target_username: input.targetUsername.trim(),
    reason,
    details,
    status: "open",
    resolved_by: null,
    created_at: now,
    updated_at: now,
  };

  const store = loadSafetyStore();
  saveSafetyStore({
    ...store,
    reports: [record, ...store.reports].slice(0, 250),
  });
  return record;
}

export function updateReportStatus(
  reportId: string,
  status: ReportStatus,
  actorId: string,
  actorUsername: string
): UserReportRecord | null {
  const store = loadSafetyStore();
  let updated: UserReportRecord | null = null;
  const nextReports = store.reports.map((r) => {
    if (r.id !== reportId) return r;
    updated = {
      ...r,
      status,
      resolved_by: actorUsername,
      updated_at: new Date().toISOString(),
    };
    return updated;
  });
  if (!updated) return null;

  const targetName = (updated as UserReportRecord).target_username;
  const log: AuditLogRecord = {
    id: makeId("aud"),
    actor_id: actorId,
    actor_username: actorUsername,
    action: `report_${status}`,
    target: `@${targetName}`,
    details: `Marked report ${reportId} as ${status}`,
    created_at: new Date().toISOString(),
  };
  saveSafetyStore({
    ...store,
    reports: nextReports,
    auditLogs: [log, ...store.auditLogs].slice(0, 400),
  });
  return updated;
}

export function appendAuditLog(input: {
  actorId: string;
  actorUsername: string;
  action: string;
  target: string;
  details: string;
}): AuditLogRecord {
  const entry: AuditLogRecord = {
    id: makeId("aud"),
    actor_id: input.actorId,
    actor_username: input.actorUsername,
    action: input.action.trim(),
    target: input.target.trim(),
    details: input.details.trim().slice(0, 300),
    created_at: new Date().toISOString(),
  };
  const store = loadSafetyStore();
  saveSafetyStore({
    ...store,
    auditLogs: [entry, ...store.auditLogs].slice(0, 400),
  });
  return entry;
}

/** Computes mutual follow/connection user IDs between viewer and target user. */
export function computeMutualUserIds(
  follows: Array<{ follower_id: string; following_id: string }>,
  viewerId: string,
  targetId: string
): string[] {
  if (!viewerId || !targetId || viewerId === targetId) return [];
  const viewerFollowing = new Set(
    follows.filter((f) => f.follower_id === viewerId).map((f) => f.following_id)
  );
  const targetFollowers = new Set(
    follows.filter((f) => f.following_id === targetId).map((f) => f.follower_id)
  );
  const mutual: string[] = [];
  for (const id of viewerFollowing) {
    if (targetFollowers.has(id) && id !== viewerId && id !== targetId) {
      mutual.push(id);
    }
  }
  return mutual;
}
