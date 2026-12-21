-- Syroo Instagram-Style Social Experience
-- Safe & idempotent migration executed automatically by scripts/migrate.mjs

-- 1. Profile Extras (bio, website, verified badge)
CREATE TABLE IF NOT EXISTS public.social_profile_extras (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  bio text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  is_verified boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Posts & Reels
CREATE TABLE IF NOT EXISTS public.social_posts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_type text NOT NULL CHECK (post_type IN ('post', 'reel')) DEFAULT 'post',
  caption text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  media_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  filter_id text NOT NULL DEFAULT 'normal',
  hashtags text[] NOT NULL DEFAULT '{}'::text[],
  mentions text[] NOT NULL DEFAULT '{}'::text[],
  tagged_user_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_created
  ON public.social_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_posts_author
  ON public.social_posts (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_posts_type
  ON public.social_posts (post_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_posts_hashtags
  ON public.social_posts USING gin (hashtags);

-- 3. Post Likes
CREATE TABLE IF NOT EXISTS public.social_likes (
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_social_likes_user
  ON public.social_likes (user_id, created_at DESC);

-- 4. Comments & Threaded Replies
CREATE TABLE IF NOT EXISTS public.social_comments (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.social_comments(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (length(trim(content)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_comments_post
  ON public.social_comments (post_id, created_at ASC);

-- 5. Follows Graph
CREATE TABLE IF NOT EXISTS public.social_follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_social_follows_following
  ON public.social_follows (following_id);

-- 6. Saved / Bookmarked Posts
CREATE TABLE IF NOT EXISTS public.social_saved_posts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

-- 7. Stories (24h expiring)
CREATE TABLE IF NOT EXISTS public.social_stories (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  media_url text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')) DEFAULT 'image',
  caption text NOT NULL DEFAULT '',
  filter_id text NOT NULL DEFAULT 'normal',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours')
);

CREATE INDEX IF NOT EXISTS idx_social_stories_active
  ON public.social_stories (expires_at DESC, created_at DESC);

-- 8. Story Views & Reactions
CREATE TABLE IF NOT EXISTS public.social_story_views (
  story_id uuid NOT NULL REFERENCES public.social_stories(id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction text,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (story_id, viewer_id)
);

-- 9. Story Highlights
CREATE TABLE IF NOT EXISTS public.social_highlights (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(trim(title)) > 0),
  cover_url text NOT NULL,
  story_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_highlights_author
  ON public.social_highlights (author_id, created_at DESC);

-- 10. Social Notifications (Activity feed)
CREATE TABLE IF NOT EXISTS public.social_notifications (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  recipient_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('like', 'comment', 'follow', 'mention', 'story_reply', 'story_reaction')),
  post_id uuid REFERENCES public.social_posts(id) ON DELETE CASCADE,
  story_id uuid REFERENCES public.social_stories(id) ON DELETE CASCADE,
  message text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_social_notifications_recipient
  ON public.social_notifications (recipient_id, is_read, created_at DESC);

-- Enable RLS on all social tables
ALTER TABLE public.social_profile_extras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_saved_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_story_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_highlights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_notifications ENABLE ROW LEVEL SECURITY;

-- Helper expression check via function (idempotent)
CREATE OR REPLACE FUNCTION public.syroo_is_approved_social_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND (approval_status = 'approved' OR is_admin = true)
  );
$$;

-- RLS: social_profile_extras
DROP POLICY IF EXISTS "social_profile_extras_select" ON public.social_profile_extras;
CREATE POLICY "social_profile_extras_select" ON public.social_profile_extras
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_profile_extras_upsert_own" ON public.social_profile_extras;
CREATE POLICY "social_profile_extras_upsert_own" ON public.social_profile_extras
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- RLS: social_posts
DROP POLICY IF EXISTS "social_posts_select" ON public.social_posts;
CREATE POLICY "social_posts_select" ON public.social_posts
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_posts_insert" ON public.social_posts;
CREATE POLICY "social_posts_insert" ON public.social_posts
  FOR INSERT WITH CHECK (auth.uid() = author_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_posts_update_own" ON public.social_posts;
CREATE POLICY "social_posts_update_own" ON public.social_posts
  FOR UPDATE USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

DROP POLICY IF EXISTS "social_posts_delete_own_or_admin" ON public.social_posts;
CREATE POLICY "social_posts_delete_own_or_admin" ON public.social_posts
  FOR DELETE USING (
    auth.uid() = author_id
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- RLS: social_likes
DROP POLICY IF EXISTS "social_likes_select" ON public.social_likes;
CREATE POLICY "social_likes_select" ON public.social_likes
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_likes_insert" ON public.social_likes;
CREATE POLICY "social_likes_insert" ON public.social_likes
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_likes_delete" ON public.social_likes;
CREATE POLICY "social_likes_delete" ON public.social_likes
  FOR DELETE USING (auth.uid() = user_id);

-- RLS: social_comments
DROP POLICY IF EXISTS "social_comments_select" ON public.social_comments;
CREATE POLICY "social_comments_select" ON public.social_comments
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_comments_insert" ON public.social_comments;
CREATE POLICY "social_comments_insert" ON public.social_comments
  FOR INSERT WITH CHECK (auth.uid() = author_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_comments_delete" ON public.social_comments;
CREATE POLICY "social_comments_delete" ON public.social_comments
  FOR DELETE USING (
    auth.uid() = author_id
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- RLS: social_follows
DROP POLICY IF EXISTS "social_follows_select" ON public.social_follows;
CREATE POLICY "social_follows_select" ON public.social_follows
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_follows_insert" ON public.social_follows;
CREATE POLICY "social_follows_insert" ON public.social_follows
  FOR INSERT WITH CHECK (auth.uid() = follower_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_follows_delete" ON public.social_follows;
CREATE POLICY "social_follows_delete" ON public.social_follows
  FOR DELETE USING (auth.uid() = follower_id);

-- RLS: social_saved_posts (private to owner)
DROP POLICY IF EXISTS "social_saved_select_own" ON public.social_saved_posts;
CREATE POLICY "social_saved_select_own" ON public.social_saved_posts
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "social_saved_insert_own" ON public.social_saved_posts;
CREATE POLICY "social_saved_insert_own" ON public.social_saved_posts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "social_saved_delete_own" ON public.social_saved_posts;
CREATE POLICY "social_saved_delete_own" ON public.social_saved_posts
  FOR DELETE USING (auth.uid() = user_id);

-- RLS: social_stories
DROP POLICY IF EXISTS "social_stories_select" ON public.social_stories;
CREATE POLICY "social_stories_select" ON public.social_stories
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_stories_insert" ON public.social_stories;
CREATE POLICY "social_stories_insert" ON public.social_stories
  FOR INSERT WITH CHECK (auth.uid() = author_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_stories_delete" ON public.social_stories;
CREATE POLICY "social_stories_delete" ON public.social_stories
  FOR DELETE USING (
    auth.uid() = author_id
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- RLS: social_story_views
DROP POLICY IF EXISTS "social_story_views_select" ON public.social_story_views;
CREATE POLICY "social_story_views_select" ON public.social_story_views
  FOR SELECT USING (
    auth.uid() = viewer_id
    OR EXISTS (
      SELECT 1 FROM public.social_stories s
      WHERE s.id = story_id AND s.author_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "social_story_views_upsert" ON public.social_story_views;
CREATE POLICY "social_story_views_upsert" ON public.social_story_views
  FOR ALL USING (auth.uid() = viewer_id) WITH CHECK (auth.uid() = viewer_id);

-- RLS: social_highlights
DROP POLICY IF EXISTS "social_highlights_select" ON public.social_highlights;
CREATE POLICY "social_highlights_select" ON public.social_highlights
  FOR SELECT USING (public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_highlights_manage_own" ON public.social_highlights;
CREATE POLICY "social_highlights_manage_own" ON public.social_highlights
  FOR ALL USING (auth.uid() = author_id) WITH CHECK (auth.uid() = author_id);

-- RLS: social_notifications
DROP POLICY IF EXISTS "social_notifications_select_own" ON public.social_notifications;
CREATE POLICY "social_notifications_select_own" ON public.social_notifications
  FOR SELECT USING (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "social_notifications_insert_actor" ON public.social_notifications;
CREATE POLICY "social_notifications_insert_actor" ON public.social_notifications
  FOR INSERT WITH CHECK (auth.uid() = actor_id AND public.syroo_is_approved_social_user());

DROP POLICY IF EXISTS "social_notifications_update_own" ON public.social_notifications;
CREATE POLICY "social_notifications_update_own" ON public.social_notifications
  FOR UPDATE USING (auth.uid() = recipient_id) WITH CHECK (auth.uid() = recipient_id);

-- Safe Realtime registration
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_posts; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_likes; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_comments; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_follows; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_stories; EXCEPTION WHEN duplicate_object THEN NULL; END;
    BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.social_notifications; EXCEPTION WHEN duplicate_object THEN NULL; END;
  END IF;
END $$;

-- Immediately refresh Supabase PostgREST schema cache so social_* tables are discoverable
NOTIFY pgrst, 'reload schema';

