-- Ensure chat-images and chat-files buckets exist and allow authenticated uploads for Syroo Social & Chat
-- Safe & idempotent migration executed automatically by scripts/migrate.mjs

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('chat-images', 'chat-images', true),
  ('chat-files', 'chat-files', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for chat-images
DROP POLICY IF EXISTS "Public read chat-images" ON storage.objects;
CREATE POLICY "Public read chat-images" ON storage.objects
  FOR SELECT USING (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "Authenticated upload chat-images" ON storage.objects;
CREATE POLICY "Authenticated upload chat-images" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "Owner delete chat-images" ON storage.objects;
CREATE POLICY "Owner delete chat-images" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'chat-images'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

-- Storage policies for chat-files
DROP POLICY IF EXISTS "Public read chat-files" ON storage.objects;
CREATE POLICY "Public read chat-files" ON storage.objects
  FOR SELECT USING (bucket_id = 'chat-files');

DROP POLICY IF EXISTS "Authenticated upload chat-files" ON storage.objects;
CREATE POLICY "Authenticated upload chat-files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chat-files');

DROP POLICY IF EXISTS "Owner delete chat-files" ON storage.objects;
CREATE POLICY "Owner delete chat-files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'chat-files'
    AND (
      (storage.foldername(name))[2] = auth.uid()::text
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

-- Refresh Supabase PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
