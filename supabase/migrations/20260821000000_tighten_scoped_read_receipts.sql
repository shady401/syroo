-- Tighten per-conversation read receipts RLS so users can only view seen status
-- for Global Chat or conversations where they are a member (plus their own receipts).
-- Safe & idempotent migration.

DROP POLICY IF EXISTS "Authenticated users read conversation read receipts" ON public.conversation_read_receipts;

CREATE POLICY "Authenticated users read conversation read receipts"
  ON public.conversation_read_receipts FOR SELECT TO authenticated
  USING (
    conversation_key = 'global'
    OR user_id = auth.uid()
    OR (
      conversation_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      AND public.is_conversation_member(conversation_key::uuid)
    )
  );
