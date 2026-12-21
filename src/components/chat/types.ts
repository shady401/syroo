import type { Database as DB } from "@/integrations/supabase/types";

export type Message = DB["public"]["Tables"]["messages"]["Row"] & {
  conversation_id?: string | null;
};
export type Reaction = DB["public"]["Tables"]["message_reactions"]["Row"];

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface UserProfile {
  id: string;
  username: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  is_admin: boolean;
  is_moderator?: boolean;
  approval_status?: ApprovalStatus;
  signup_order?: number | null;
  created_at?: string;
  updated_at?: string;
}

export type ConversationType = "global" | "dm" | "group";
export type ConversationFilter = "all" | "dm" | "group";

export interface ConversationRow {
  id: string;
  type: "dm" | "group";
  name: string | null;
  description: string | null;
  avatar_url: string | null;
  created_by: string | null;
  dm_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationMemberRow {
  conversation_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  joined_at: string;
}

export interface ConversationItem {
  id: string; // "global" or conversation UUID
  type: ConversationType;
  title: string;
  subtitle?: string;
  description?: string | null;
  avatarUrl?: string | null;
  partner?: UserProfile;
  createdBy?: string | null;
  memberIds: string[];
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
  unreadCount: number;
  hasUnreadMention?: boolean;
  typingLabel?: string | null;
}

export interface MessageRow {
  content: string | null;
  file_type: string | null;
  image_url: string | null;
}

export interface MessageUpdate {
  seen_at?: string;
  content?: string | null;
  edited_at?: string;
  sender_id?: string;
  image_url?: string | null;
  reply_to_id?: string | null;
  file_type?: string | null;
  conversation_id?: string | null;
}

export interface MessageInsert {
  sender_id: string;
  content?: string | null;
  image_url?: string | null;
  reply_to_id?: string | null;
  file_type?: string | null;
  conversation_id?: string | null;
}

export interface ChatBoxProps {
  profile: UserProfile;
  onProfileUpdated: (profile: UserProfile) => void;
  onLogout: () => void;
  onBanned?: (info: { reason?: string; banned_by?: string }) => void;
  onMobileViewChange?: (view: "list" | "chat") => void;
}

export interface GameSession {
  id: string;
  message_id: string;
  game_type: "rps" | "ttt" | "chess";
  created_by: string;
  state: Record<string, unknown>;
  status: "waiting" | "active" | "finished";
  winner: string | null;
  created_at: string;
  updated_at: string;
}

export interface GameScore {
  id: string;
  player_name: string;
  game_type: string;
  wins: number;
  losses: number;
  draws: number;
}

export interface EditHistory {
  id: string;
  message_id: string;
  old_content: string | null;
  edited_by: string;
  edited_at: string;
}

export interface ReplyPreview {
  name: string;
  content: string | null;
  hasImage: boolean;
  isInvisible: boolean;
  imageUrl?: string | null;
  fileType?: string | null;
}
