import { useMemo, useState } from "react";
import {
  X,
  Search,
  Users,
  Check,
  UserPlus,
  MessageSquare,
  LogOut,
  Trash2,
} from "lucide-react";
import { UserAvatar } from "./UserAvatar";
import type { ConversationItem, UserProfile } from "./types";
import { normalizeUsername, validateGroupCreation } from "@/lib/chatLogic";

// ─── 1. New Personal Chat (DM by @username) ───────────────────────────────────
interface NewDirectChatModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  members: UserProfile[];
  onlineUserIds: Set<string>;
  onSelectUser: (member: UserProfile) => Promise<void> | void;
}

export const NewDirectChatModal = ({
  open,
  onClose,
  currentUser,
  members,
  onlineUserIds,
  onSelectUser,
}: NewDirectChatModalProps) => {
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectable = useMemo(() => {
    const q = normalizeUsername(query);
    const others = members.filter((m) => m.id !== currentUser.id);
    const matched = q
      ? others.filter(
          (m) =>
            m.username.toLowerCase().includes(q) ||
            m.full_name.toLowerCase().includes(q)
        )
      : others;
    return [...matched].sort((a, b) => {
      const aOnline = onlineUserIds.has(a.id) ? 1 : 0;
      const bOnline = onlineUserIds.has(b.id) ? 1 : 0;
      if (aOnline !== bOnline) return bOnline - aOnline;
      return a.full_name.localeCompare(b.full_name);
    });
  }, [members, currentUser.id, query, onlineUserIds]);

  if (!open) return null;

  const handleOpenMember = async (member: UserProfile) => {
    setError(null);
    setBusyId(member.id);
    try {
      await onSelectUser(member);
      setQuery("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start chat.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDirectUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeUsername(query);
    if (!normalized) return;
    if (normalized === currentUser.username.toLowerCase()) {
      setError("You cannot start a direct chat with yourself.");
      return;
    }
    const exact = members.find((m) => m.username.toLowerCase() === normalized);
    if (!exact) {
      setError(`No approved user found with @${normalized}.`);
      return;
    }
    await handleOpenMember(exact);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[82dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <h2 className="font-syne text-base font-bold text-white">New Direct Message</h2>
            <p className="text-xs text-white/45 mt-0.5">
              Enter an @username or choose a member
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleDirectUsernameSubmit} className="p-3.5 border-b border-white/10 space-y-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="@username or name"
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.05] border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
              />
            </div>
            <button
              type="submit"
              disabled={!query.trim() || !!busyId}
              className="h-10 px-4 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors shrink-0"
            >
              Chat
            </button>
          </div>
          {error && <p className="text-xs text-red-400">{error}</p>}
        </form>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {selectable.length === 0 ? (
            <p className="text-center text-xs text-white/45 py-8">
              No matching approved members found.
            </p>
          ) : (
            selectable.map((member) => {
              const online = onlineUserIds.has(member.id);
              const isBusy = busyId === member.id;
              return (
                <button
                  key={member.id}
                  type="button"
                  disabled={!!busyId}
                  onClick={() => handleOpenMember(member)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.07] transition-colors text-left disabled:opacity-50"
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={member.full_name}
                      avatarUrl={member.avatar_url}
                      size="md"
                    />
                    {online && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-2 ring-[#0a0a0a]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-white truncate">
                        {member.full_name}
                      </span>
                      {member.is_admin && (
                        <span className="text-[11px] text-white/45">· Admin</span>
                      )}
                    </div>
                    <p className="text-xs text-white/45 truncate">
                      @{member.username} · {online ? "Online" : "Offline"}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-white/60 shrink-0">
                    {isBusy ? "Opening..." : "Message"}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

// ─── 2. Create Group Modal (WhatsApp-style) ───────────────────────────────────
interface CreateGroupModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  members: UserProfile[];
  onlineUserIds: Set<string>;
  onCreateGroup: (name: string, description: string, memberIds: string[]) => Promise<void> | void;
}

export const CreateGroupModal = ({
  open,
  onClose,
  currentUser,
  members,
  onlineUserIds,
  onCreateGroup,
}: CreateGroupModalProps) => {
  const [groupName, setGroupName] = useState("");
  const [description, setDescription] = useState("");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const others = useMemo(
    () => members.filter((m) => m.id !== currentUser.id),
    [members, currentUser.id]
  );

  const filtered = useMemo(() => {
    const q = normalizeUsername(search);
    if (!q) return others;
    return others.filter(
      (m) =>
        m.username.toLowerCase().includes(q) ||
        m.full_name.toLowerCase().includes(q)
    );
  }, [others, search]);

  if (!open) return null;

  const toggleMember = (id: string) => {
    setError(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateGroupCreation(groupName, selectedIds, currentUser.id);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreateGroup(validation.name, description.trim(), validation.memberIds);
      setGroupName("");
      setDescription("");
      setSearch("");
      setSelectedIds([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create group.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[86dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-syne text-base font-bold text-white">Create Group</h2>
              <p className="text-xs text-white/45">
                {selectedIds.length} selected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 space-y-3 border-b border-white/10">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/70" htmlFor="syroo-group-name">
                Group Name
              </label>
              <input
                id="syroo-group-name"
                type="text"
                autoFocus
                maxLength={50}
                value={groupName}
                onChange={(e) => {
                  setGroupName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Design Team"
                className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-white/70" htmlFor="syroo-group-desc">
                Description (optional)
              </label>
              <input
                id="syroo-group-desc"
                type="text"
                maxLength={120}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this group about?"
                className="w-full h-10 px-3 rounded-xl bg-white/[0.05] border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
              />
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-white/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Add members by @username..."
                className="w-full h-9 pl-9 pr-3 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/30"
              />
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {selectedIds.map((uid) => {
                  const m = members.find((x) => x.id === uid);
                  if (!m) return null;
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => toggleMember(uid)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white text-black text-xs font-medium hover:bg-white/90 transition-colors"
                    >
                      <span>@{m.username}</span>
                      <X className="w-3 h-3" />
                    </button>
                  );
                })}
              </div>
            )}

            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filtered.length === 0 ? (
              <p className="text-center text-xs text-white/45 py-8">
                No approved members available.
              </p>
            ) : (
              filtered.map((member) => {
                const checked = selectedIds.includes(member.id);
                const online = onlineUserIds.has(member.id);
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => toggleMember(member.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                      checked ? "bg-white/[0.1]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <UserAvatar
                        name={member.full_name}
                        avatarUrl={member.avatar_url}
                        size="sm"
                      />
                      {online && (
                        <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#22c55e] ring-2 ring-[#0a0a0a]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {member.full_name}
                      </p>
                      <p className="text-xs text-white/45 truncate">@{member.username}</p>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        checked
                          ? "bg-white border-white text-black"
                          : "border-white/25 text-transparent"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3.5 border-t border-white/10 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 rounded-xl text-xs font-medium text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !groupName.trim() || selectedIds.length === 0}
              className="h-10 px-5 rounded-xl bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-40 transition-colors"
            >
              {submitting ? "Creating..." : "Create Group"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ─── 3. Group Info & Members Modal ────────────────────────────────────────────
interface GroupInfoModalProps {
  open: boolean;
  onClose: () => void;
  conversation: ConversationItem | null;
  currentUser: UserProfile;
  allMembers: UserProfile[];
  onlineUserIds: Set<string>;
  onAddMember: (conversationId: string, userId: string) => Promise<void> | void;
  onRemoveMember: (conversationId: string, userId: string) => Promise<void> | void;
  onLeaveGroup: (conversationId: string) => Promise<void> | void;
  onMessageMember: (member: UserProfile) => void;
}

export const GroupInfoModal = ({
  open,
  onClose,
  conversation,
  currentUser,
  allMembers,
  onlineUserIds,
  onAddMember,
  onRemoveMember,
  onLeaveGroup,
  onMessageMember,
}: GroupInfoModalProps) => {
  const [addingMode, setAddingMode] = useState(false);
  const [search, setSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const memberProfiles = useMemo(() => {
    if (!conversation) return [];
    const ids = new Set(conversation.memberIds);
    return allMembers.filter((m) => ids.has(m.id));
  }, [conversation, allMembers]);

  const addableProfiles = useMemo(() => {
    if (!conversation) return [];
    const ids = new Set(conversation.memberIds);
    const q = normalizeUsername(search);
    return allMembers
      .filter((m) => !ids.has(m.id))
      .filter(
        (m) =>
          !q ||
          m.username.toLowerCase().includes(q) ||
          m.full_name.toLowerCase().includes(q)
      );
  }, [conversation, allMembers, search]);

  if (!open || !conversation || conversation.type !== "group") return null;

  const canManage =
    currentUser.is_admin || conversation.createdBy === currentUser.id;

  return (
    <div
      className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#0a0a0a] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[84dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="min-w-0">
            <h2 className="font-syne text-base font-bold text-white truncate">
              {conversation.title}
            </h2>
            <p className="text-xs text-white/45 mt-0.5 tabular-nums">
              Group · {memberProfiles.length} members
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {conversation.description && (
          <div className="px-4 py-3 border-b border-white/10 text-xs text-white/70">
            {conversation.description}
          </div>
        )}

        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
          <span className="text-xs font-medium text-white/60">
            {addingMode ? "Add people to group" : "Members"}
          </span>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setAddingMode((v) => !v);
                setSearch("");
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-white/80"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{addingMode ? "Done" : "Add Member"}</span>
            </button>
          )}
        </div>

        {addingMode ? (
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by @username..."
              className="w-full h-9 px-3 rounded-xl bg-white/[0.05] border border-white/15 text-xs text-white placeholder:text-white/35 focus:outline-none focus:border-white/40"
            />
            {addableProfiles.length === 0 ? (
              <p className="text-center text-xs text-white/45 py-6">
                All approved members are already in this group.
              </p>
            ) : (
              addableProfiles.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 px-2.5 py-2 rounded-xl hover:bg-white/[0.05]"
                >
                  <UserAvatar name={m.full_name} avatarUrl={m.avatar_url} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">{m.full_name}</p>
                    <p className="text-xs text-white/45 truncate">@{m.username}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busyUserId === m.id}
                    onClick={async () => {
                      setBusyUserId(m.id);
                      try {
                        await onAddMember(conversation.id, m.id);
                      } finally {
                        setBusyUserId(null);
                      }
                    }}
                    className="h-8 px-3 rounded-lg bg-white text-black text-xs font-semibold hover:bg-white/90 disabled:opacity-50"
                  >
                    {busyUserId === m.id ? "Adding..." : "Add"}
                  </button>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {memberProfiles.map((member) => {
              const online = onlineUserIds.has(member.id);
              const isSelf = member.id === currentUser.id;
              const isCreator = member.id === conversation.createdBy;
              return (
                <div
                  key={member.id}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-white/[0.05]"
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      name={member.full_name}
                      avatarUrl={member.avatar_url}
                      size="sm"
                    />
                    {online && (
                      <span className="absolute bottom-0 right-0 w-2 h-2 rounded-full bg-[#22c55e] ring-2 ring-[#0a0a0a]" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {member.full_name}
                      {isSelf ? " (You)" : ""}
                    </p>
                    <p className="text-xs text-white/45 truncate">
                      @{member.username}
                      {isCreator ? " · Creator" : member.is_admin ? " · Admin" : ""}
                      {online ? " · Online" : ""}
                    </p>
                  </div>
                  {!isSelf && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onMessageMember(member);
                        }}
                        title="Direct message"
                        className="h-8 w-8 rounded-lg flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                      {canManage && !isCreator && (
                        <button
                          type="button"
                          disabled={busyUserId === member.id}
                          onClick={async () => {
                            setBusyUserId(member.id);
                            try {
                              await onRemoveMember(conversation.id, member.id);
                            } finally {
                              setBusyUserId(null);
                            }
                          }}
                          title="Remove from group"
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-white/55 hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="p-3.5 border-t border-white/10 flex items-center justify-between">
          <button
            type="button"
            onClick={async () => {
              await onLeaveGroup(conversation.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-red-400 hover:bg-red-500/10 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Leave Group</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-xl bg-white/10 text-xs font-medium text-white hover:bg-white/15 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
