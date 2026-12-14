-- Syroo Conversations (Global + Personal DMs + Groups), Account Approvals, and Visible 1st Admin Presence/Read Receipts
-- Safe & idempotent migration executed automatically by scripts/migrate.mjs

-- 1. Account approval workflow on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_approval_status_check'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_approval_status_check
      CHECK (approval_status IN ('pending', 'approved', 'rejected'));
  END IF;
END $$;

-- Ensure the 1st admin is always approved
UPDATE public.profiles SET approval_status = 'approved' WHERE is_admin = true;

-- Helper: returns true if the authenticated user is approved or is admin
CREATE OR REPLACE FUNCTION public.is_approved_user() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND (is_admin = true OR approval_status = 'approved')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_approved_user() TO authenticated;

-- Update handle_new_user() so 1st registered user is approved Admin, and every subsequent signup is 'pending' until approved by Admin
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER
  SET search_path TO 'public', 'auth'
AS $$
DECLARE
  existing_count bigint;
  is_first_user boolean;
  raw_username text;
  clean_username text;
  display_full_name text;
BEGIN
  PERFORM pg_advisory_xact_lock(8842101);

  SELECT count(*) INTO existing_count FROM public.profiles;
  is_first_user := (existing_count = 0);

  raw_username := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'username'), ''),
    split_part(coalesce(NEW.email, NEW.id::text), '@', 1)
  );
  clean_username := lower(regexp_replace(raw_username, '[^a-zA-Z0-9_]', '', 'g'));
  IF length(clean_username) < 3 THEN
    clean_username := 'user_' || substr(replace(NEW.id::text, '-', ''), 1, 6);
  END IF;

  IF EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = clean_username) THEN
    clean_username := substr(clean_username, 1, 18) || '_' || substr(replace(NEW.id::text, '-', ''), 1, 4);
  END IF;

  display_full_name := coalesce(
    nullif(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    clean_username
  );

  INSERT INTO public.profiles (id, username, full_name, email, avatar_url, is_admin, approval_status)
  VALUES (
    NEW.id,
    clean_username,
    display_full_name,
    lower(coalesce(NEW.email, '')),
    nullif(trim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    is_first_user,
    CASE WHEN is_first_user THEN 'approved' ELSE 'pending' END
  )
  ON CONFLICT (id) DO NOTHING;

  IF is_first_user THEN
    INSERT INTO public.admin_roles (user_name, granted_by)
    VALUES (clean_username, 'system')
    ON CONFLICT (user_name) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Tighten profiles RLS: non-admins cannot modify is_admin or approval_status; admins can approve/reject any member
DROP POLICY IF EXISTS "Users can insert own non-admin profile" ON public.profiles;
CREATE POLICY "Users can insert own non-admin profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() AND is_admin = false AND approval_status = 'pending');

DROP POLICY IF EXISTS "Users can update own profile safely" ON public.profiles;
CREATE POLICY "Users can update own profile safely"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND is_admin = (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid())
    AND approval_status = (SELECT p.approval_status FROM public.profiles p WHERE p.id = auth.uid())
  );

DROP POLICY IF EXISTS "Admins can update any profile approval" ON public.profiles;
CREATE POLICY "Admins can update any profile approval"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 2. Make 1st Admin visible everywhere in read receipts (remove ghost admin exclusion)
DROP POLICY IF EXISTS "Authenticated users can read chat read receipts" ON public.chat_read_receipts;
CREATE POLICY "Authenticated users can read chat read receipts"
  ON public.chat_read_receipts FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Non-admin users can upsert own read receipt" ON public.chat_read_receipts;
DROP POLICY IF EXISTS "Users can upsert own read receipt" ON public.chat_read_receipts;
CREATE POLICY "Users can upsert own read receipt"
  ON public.chat_read_receipts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Non-admin users can update own read receipt" ON public.chat_read_receipts;
DROP POLICY IF EXISTS "Users can update own read receipt" ON public.chat_read_receipts;
CREATE POLICY "Users can update own read receipt"
  ON public.chat_read_receipts FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 3. Conversations & Conversation Members (Personal DMs & WhatsApp-style Groups)
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('dm', 'group')),
  name text,
  description text,
  avatar_url text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  dm_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.conversation_members (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_conversation_members_user_id
  ON public.conversation_members (user_id);

-- Link messages to conversations (NULL conversation_id = Global Chat)
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES public.conversations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_at
  ON public.messages (conversation_id, created_at DESC);

-- Per-conversation read receipts (conversation_key = 'global' or conversation uuid text)
CREATE TABLE IF NOT EXISTS public.conversation_read_receipts (
  conversation_key text NOT NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_seen_message_id uuid REFERENCES public.messages(id) ON DELETE SET NULL,
  last_seen_created_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_key, user_id)
);

ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_read_receipts ENABLE ROW LEVEL SECURITY;

-- Enable realtime on new tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_members;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.conversation_read_receipts;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- Helper to check membership without recursive RLS issues
CREATE OR REPLACE FUNCTION public.is_conversation_member(p_conversation_id uuid) RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.conversation_members
    WHERE conversation_id = p_conversation_id
      AND user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_conversation_member(uuid) TO authenticated;

-- Conversations RLS
DROP POLICY IF EXISTS "Members can read own conversations" ON public.conversations;
CREATE POLICY "Members can read own conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING (
    public.is_conversation_member(id)
    OR created_by = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Approved users can create conversations" ON public.conversations;
CREATE POLICY "Approved users can create conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "Conversation creators or admins can update conversations" ON public.conversations;
CREATE POLICY "Conversation creators or admins can update conversations"
  ON public.conversations FOR UPDATE TO authenticated
  USING (
    public.is_conversation_member(id)
    OR public.is_admin()
  )
  WITH CHECK (
    public.is_conversation_member(id)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Conversation creators or admins can delete conversations" ON public.conversations;
CREATE POLICY "Conversation creators or admins can delete conversations"
  ON public.conversations FOR DELETE TO authenticated
  USING (created_by = auth.uid() OR public.is_admin());

-- Conversation members RLS
DROP POLICY IF EXISTS "Members can read conversation members" ON public.conversation_members;
CREATE POLICY "Members can read conversation members"
  ON public.conversation_members FOR SELECT TO authenticated
  USING (
    public.is_conversation_member(conversation_id)
    OR user_id = auth.uid()
    OR public.is_admin()
  );

DROP POLICY IF EXISTS "Approved users can add conversation members" ON public.conversation_members;
CREATE POLICY "Approved users can add conversation members"
  ON public.conversation_members FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND (
      user_id = auth.uid()
      OR public.is_conversation_member(conversation_id)
      OR EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = conversation_id AND c.created_by = auth.uid()
      )
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Members can leave or owners/admins can remove" ON public.conversation_members;
CREATE POLICY "Members can leave or owners/admins can remove"
  ON public.conversation_members FOR DELETE TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.created_by = auth.uid()
    )
    OR public.is_admin()
  );

-- Conversation read receipts RLS
DROP POLICY IF EXISTS "Authenticated users read conversation read receipts" ON public.conversation_read_receipts;
CREATE POLICY "Authenticated users read conversation read receipts"
  ON public.conversation_read_receipts FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users upsert own conversation read receipt" ON public.conversation_read_receipts;
CREATE POLICY "Users upsert own conversation read receipt"
  ON public.conversation_read_receipts FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users update own conversation read receipt" ON public.conversation_read_receipts;
CREATE POLICY "Users update own conversation read receipt"
  ON public.conversation_read_receipts FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Messages RLS updated to scope DMs & Groups while keeping Global Chat open to all approved users
DROP POLICY IF EXISTS "Authenticated read messages" ON public.messages;
CREATE POLICY "Authenticated read messages"
  ON public.messages FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (
      conversation_id IS NULL
      OR public.is_conversation_member(conversation_id)
      OR public.is_admin()
    )
  );

DROP POLICY IF EXISTS "Auth insert own messages" ON public.messages;
CREATE POLICY "Auth insert own messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = (auth.uid())::text
    AND public.is_approved_user()
    AND (
      conversation_id IS NULL
      OR public.is_conversation_member(conversation_id)
    )
  );
