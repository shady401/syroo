-- Syroo Moderator Role & Single-Account Instagram Reels Feed Config
-- Safe, idempotent migration (no recursive RLS policies)

-- 1. Add spare moderator role flag (and ensure approval_status exists) on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_moderator boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'approved';

CREATE INDEX IF NOT EXISTS idx_profiles_is_moderator
  ON public.profiles (is_moderator)
  WHERE is_moderator = true;

-- 2. SECURITY DEFINER role helpers (prevent RLS infinite recursion on profiles)
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_staff() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND (is_admin = true OR is_moderator = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_user() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT EXISTS(
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND (is_admin = true OR is_moderator = true OR approval_status = 'approved')
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_moderator() RETURNS boolean
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT is_moderator FROM public.profiles WHERE id = auth.uid()),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_approval_status() RETURNS text
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (SELECT approval_status FROM public.profiles WHERE id = auth.uid()),
    'pending'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_approved_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_is_moderator() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_approval_status() TO authenticated;

-- 3. Tighten profiles RLS using SECURITY DEFINER helpers
DROP POLICY IF EXISTS "Users can insert own non-admin profile" ON public.profiles;
CREATE POLICY "Users can insert own non-admin profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (
    id = auth.uid()
    AND is_admin = false
    AND is_moderator = false
    AND approval_status = 'pending'
  );

DROP POLICY IF EXISTS "Users can update own profile safely" ON public.profiles;
CREATE POLICY "Users can update own profile safely"
  ON public.profiles FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (
    id = auth.uid()
    AND is_admin = public.is_admin()
    AND is_moderator = public.current_user_is_moderator()
    AND approval_status = public.current_user_approval_status()
  );

DROP POLICY IF EXISTS "profiles_admin_update_moderator" ON public.profiles;
DROP POLICY IF EXISTS "Admins can update any profile approval" ON public.profiles;
CREATE POLICY "Admins can update any profile approval"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Moderators can approve regular members" ON public.profiles;
CREATE POLICY "Moderators can approve regular members"
  ON public.profiles FOR UPDATE TO authenticated
  USING (public.is_staff() AND is_admin = false AND is_moderator = false)
  WITH CHECK (public.is_staff() AND is_admin = false AND is_moderator = false);

-- 4. Shared app settings table (stores Behold.so Instagram Reels feed config)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.app_settings TO authenticated;

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "app_settings_read_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_read_authenticated"
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (key IN ('instagram_reels_feed', 'curated_reels_feed') OR public.is_staff());

DROP POLICY IF EXISTS "app_settings_write_staff" ON public.app_settings;
CREATE POLICY "app_settings_write_staff"
  ON public.app_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "app_settings_update_staff" ON public.app_settings;
CREATE POLICY "app_settings_update_staff"
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "app_settings_delete_staff" ON public.app_settings;
CREATE POLICY "app_settings_delete_staff"
  ON public.app_settings
  FOR DELETE
  TO authenticated
  USING (public.is_staff());

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
