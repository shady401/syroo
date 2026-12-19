-- Syroo Real-Time Voice & Video Calling (WebRTC Signaling + Call History)
-- Safe & idempotent migration executed automatically by scripts/migrate.mjs

CREATE TABLE IF NOT EXISTS public.call_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id uuid REFERENCES public.conversations(id) ON DELETE SET NULL,
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  callee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  call_type text NOT NULL CHECK (call_type IN ('voice', 'video')),
  status text NOT NULL CHECK (status IN ('ringing', 'accepted', 'rejected', 'busy', 'missed', 'ended', 'failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  answered_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  ended_reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT call_logs_distinct_participants CHECK (caller_id <> callee_id)
);

CREATE INDEX IF NOT EXISTS idx_call_logs_caller_started
  ON public.call_logs (caller_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_callee_started
  ON public.call_logs (callee_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_conversation_started
  ON public.call_logs (conversation_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_status
  ON public.call_logs (status)
  WHERE status IN ('ringing', 'accepted');

-- Keep updated_at current
CREATE OR REPLACE FUNCTION public.touch_call_logs_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_call_logs_updated_at ON public.call_logs;
CREATE TRIGGER trg_call_logs_updated_at
  BEFORE UPDATE ON public.call_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_call_logs_updated_at();

-- Enable Row Level Security
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;

-- Only call participants can view their call logs
DROP POLICY IF EXISTS "Participants can view own call logs" ON public.call_logs;
CREATE POLICY "Participants can view own call logs"
  ON public.call_logs FOR SELECT TO authenticated
  USING (caller_id = auth.uid() OR callee_id = auth.uid());

-- Only approved authenticated callers can initiate a call log to another user
DROP POLICY IF EXISTS "Approved users can create outgoing call logs" ON public.call_logs;
CREATE POLICY "Approved users can create outgoing call logs"
  ON public.call_logs FOR INSERT TO authenticated
  WITH CHECK (
    caller_id = auth.uid()
    AND caller_id <> callee_id
    AND public.is_approved_user()
  );

-- Only participants can update call status/timestamps; immutable identity columns
DROP POLICY IF EXISTS "Participants can update own call logs" ON public.call_logs;
CREATE POLICY "Participants can update own call logs"
  ON public.call_logs FOR UPDATE TO authenticated
  USING (caller_id = auth.uid() OR callee_id = auth.uid())
  WITH CHECK (
    (caller_id = auth.uid() OR callee_id = auth.uid())
    AND caller_id = (SELECT cl.caller_id FROM public.call_logs cl WHERE cl.id = call_logs.id)
    AND callee_id = (SELECT cl.callee_id FROM public.call_logs cl WHERE cl.id = call_logs.id)
    AND call_type = (SELECT cl.call_type FROM public.call_logs cl WHERE cl.id = call_logs.id)
  );

-- Participants can delete their own call log entries
DROP POLICY IF EXISTS "Participants can delete own call logs" ON public.call_logs;
CREATE POLICY "Participants can delete own call logs"
  ON public.call_logs FOR DELETE TO authenticated
  USING (caller_id = auth.uid() OR callee_id = auth.uid());

-- Enable Realtime replication for call_logs so incoming/status updates sync live
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'call_logs'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.call_logs;
    END IF;
  END IF;
END $$;
