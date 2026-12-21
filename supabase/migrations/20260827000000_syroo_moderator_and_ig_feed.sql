-- Syroo Moderator Role & Single-Account Instagram Reels Feed Config
-- Safe & idempotent migration

-- 1. Add spare moderator role flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_moderator boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_profiles_is_moderator
  ON public.profiles (is_moderator)
  WHERE is_moderator = true;

-- 2. Shared app settings table (stores single-account Behold.so Instagram Reels feed URL & display mode)
CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

-- All authenticated approved members can read the Instagram Reels feed config
DROP POLICY IF EXISTS "app_settings_read_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_read_authenticated"
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (key = 'instagram_reels_feed' OR EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND (p.is_admin = true OR p.is_moderator = true)
  ));

-- Only admins and moderators can create/update/delete Instagram Reels feed settings
DROP POLICY IF EXISTS "app_settings_write_staff" ON public.app_settings;
CREATE POLICY "app_settings_write_staff"
  ON public.app_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND (p.is_admin = true OR p.is_moderator = true)
  ));

DROP POLICY IF EXISTS "app_settings_update_staff" ON public.app_settings;
CREATE POLICY "app_settings_update_staff"
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND (p.is_admin = true OR p.is_moderator = true)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND (p.is_admin = true OR p.is_moderator = true)
  ));

DROP POLICY IF EXISTS "app_settings_delete_staff" ON public.app_settings;
CREATE POLICY "app_settings_delete_staff"
  ON public.app_settings
  FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND (p.is_admin = true OR p.is_moderator = true)
  ));

-- 3. Allow admins to promote/demote moderators on profiles
DROP POLICY IF EXISTS "profiles_admin_update_moderator" ON public.profiles;
CREATE POLICY "profiles_admin_update_moderator"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin = true
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin = true
  ));

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
