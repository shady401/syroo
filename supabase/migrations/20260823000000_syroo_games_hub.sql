-- Syroo Multiplayer Games Hub (25 Games: 11 Duels + 14 Group Party)
-- Safe & idempotent migration executed automatically by scripts/migrate.mjs

-- 1. Game Catalog & Admin Configuration
CREATE TABLE IF NOT EXISTS public.game_catalog (
  game_id text PRIMARY KEY,
  title text NOT NULL,
  category text NOT NULL CHECK (category IN ('duel', 'party')),
  is_enabled boolean NOT NULL DEFAULT true,
  min_players integer NOT NULL DEFAULT 2 CHECK (min_players >= 2),
  max_players integer NOT NULL DEFAULT 2 CHECK (max_players >= min_players),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Active & Historical Game Rooms
CREATE TABLE IF NOT EXISTS public.game_rooms (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  room_code text NOT NULL UNIQUE,
  game_id text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('duel', 'party')),
  conversation_key text NOT NULL,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  host_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('lobby', 'playing', 'finished', 'cancelled')) DEFAULT 'lobby',
  min_players integer NOT NULL DEFAULT 2 CHECK (min_players >= 2),
  max_players integer NOT NULL DEFAULT 2 CHECK (max_players >= min_players),
  allow_spectators boolean NOT NULL DEFAULT true,
  player_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  spectator_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ready_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  winner_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_rooms_conv_status
  ON public.game_rooms (conversation_key, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_rooms_code
  ON public.game_rooms (room_code);
CREATE INDEX IF NOT EXISTS idx_game_rooms_status
  ON public.game_rooms (status, updated_at DESC);

-- 3. Completed Match History (Leaderboards & History)
CREATE TABLE IF NOT EXISTS public.game_matches (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id uuid REFERENCES public.game_rooms(id) ON DELETE SET NULL,
  game_id text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('duel', 'party')),
  conversation_key text NOT NULL,
  player_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  winner_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  scores jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_matches_game_created
  ON public.game_matches (game_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_matches_players
  ON public.game_matches USING gin (player_ids);

-- 4. Per-User Game Statistics & Favorites
CREATE TABLE IF NOT EXISTS public.game_player_stats (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  game_id text NOT NULL,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  draws integer NOT NULL DEFAULT 0,
  matches_played integer NOT NULL DEFAULT 0,
  total_score integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  best_streak integer NOT NULL DEFAULT 0,
  is_favorite boolean NOT NULL DEFAULT false,
  last_played_at timestamptz,
  PRIMARY KEY (user_id, game_id)
);

-- 5. Daily Challenges (Admin-managed)
CREATE TABLE IF NOT EXISTS public.game_daily_challenges (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  challenge_date date NOT NULL DEFAULT CURRENT_DATE,
  game_id text NOT NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  target_count integer NOT NULL DEFAULT 1 CHECK (target_count >= 1),
  reward_points integer NOT NULL DEFAULT 100 CHECK (reward_points >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Game Error / Connection Monitoring Logs
CREATE TABLE IF NOT EXISTS public.game_error_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id uuid REFERENCES public.game_rooms(id) ON DELETE SET NULL,
  game_id text,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  error_message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_error_logs_created
  ON public.game_error_logs (created_at DESC);

-- Helper: updated_at trigger
CREATE OR REPLACE FUNCTION public.touch_game_rooms_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_game_rooms_updated_at ON public.game_rooms;
CREATE TRIGGER trg_game_rooms_updated_at
  BEFORE UPDATE ON public.game_rooms
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_game_rooms_updated_at();

-- Enable RLS on all game tables
ALTER TABLE public.game_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_error_logs ENABLE ROW LEVEL SECURITY;

-- game_catalog policies
DROP POLICY IF EXISTS "Approved users can view game catalog" ON public.game_catalog;
CREATE POLICY "Approved users can view game catalog"
  ON public.game_catalog FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admins can manage game catalog" ON public.game_catalog;
CREATE POLICY "Admins can manage game catalog"
  ON public.game_catalog FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

-- game_rooms policies (private duel rooms scoped to participants/admin; party rooms scoped to approved users/conversation members)
DROP POLICY IF EXISTS "Users can view authorized game rooms" ON public.game_rooms;
CREATE POLICY "Users can view authorized game rooms"
  ON public.game_rooms FOR SELECT TO authenticated
  USING (
    public.is_approved_user() AND (
      auth.uid() = ANY(player_ids)
      OR auth.uid() = ANY(spectator_ids)
      OR host_id = auth.uid()
      OR mode = 'party'
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

DROP POLICY IF EXISTS "Approved users can create game rooms" ON public.game_rooms;
CREATE POLICY "Approved users can create game rooms"
  ON public.game_rooms FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_user() AND host_id = auth.uid());

DROP POLICY IF EXISTS "Participants or admins can update game rooms" ON public.game_rooms;
CREATE POLICY "Participants or admins can update game rooms"
  ON public.game_rooms FOR UPDATE TO authenticated
  USING (
    public.is_approved_user() AND (
      auth.uid() = ANY(player_ids)
      OR auth.uid() = ANY(spectator_ids)
      OR host_id = auth.uid()
      OR status = 'lobby'
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

DROP POLICY IF EXISTS "Host or admin can delete game rooms" ON public.game_rooms;
CREATE POLICY "Host or admin can delete game rooms"
  ON public.game_rooms FOR DELETE TO authenticated
  USING (
    host_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- game_matches policies
DROP POLICY IF EXISTS "Approved users can view game matches" ON public.game_matches;
CREATE POLICY "Approved users can view game matches"
  ON public.game_matches FOR SELECT TO authenticated
  USING (
    public.is_approved_user() AND (
      mode = 'party'
      OR auth.uid() = ANY(player_ids)
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

DROP POLICY IF EXISTS "Participants can insert completed matches" ON public.game_matches;
CREATE POLICY "Participants can insert completed matches"
  ON public.game_matches FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_user() AND auth.uid() = ANY(player_ids));

-- game_player_stats policies
DROP POLICY IF EXISTS "Approved users can view stats leaderboard" ON public.game_player_stats;
CREATE POLICY "Approved users can view stats leaderboard"
  ON public.game_player_stats FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Users can upsert own stats" ON public.game_player_stats;
CREATE POLICY "Users can upsert own stats"
  ON public.game_player_stats FOR ALL TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

-- game_daily_challenges policies
DROP POLICY IF EXISTS "Approved users can read daily challenges" ON public.game_daily_challenges;
CREATE POLICY "Approved users can read daily challenges"
  ON public.game_daily_challenges FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS "Admins can manage daily challenges" ON public.game_daily_challenges;
CREATE POLICY "Admins can manage daily challenges"
  ON public.game_daily_challenges FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true))
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

-- game_error_logs policies
DROP POLICY IF EXISTS "Users can report game errors" ON public.game_error_logs;
CREATE POLICY "Users can report game errors"
  ON public.game_error_logs FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_user());

DROP POLICY IF EXISTS "Admins can view and clear game errors" ON public.game_error_logs;
CREATE POLICY "Admins can view and clear game errors"
  ON public.game_error_logs FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

DROP POLICY IF EXISTS "Admins can delete game errors" ON public.game_error_logs;
CREATE POLICY "Admins can delete game errors"
  ON public.game_error_logs FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true));

-- Register realtime tables safely
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['game_rooms', 'game_catalog', 'game_matches', 'game_daily_challenges']
    LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;
