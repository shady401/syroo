-- Fix game_rooms RLS so invited 1v1 players and group members can view and join lobbies seamlessly.
-- Safe & idempotent migration.

DROP POLICY IF EXISTS "Users can view authorized game rooms" ON public.game_rooms;
CREATE POLICY "Users can view authorized game rooms"
  ON public.game_rooms FOR SELECT TO authenticated
  USING (
    public.is_approved_user() AND (
      auth.uid() = ANY(player_ids)
      OR auth.uid() = ANY(spectator_ids)
      OR host_id = auth.uid()
      OR mode = 'party'
      OR status = 'lobby'
      OR (settings->>'targetUserId') = auth.uid()::text
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );

DROP POLICY IF EXISTS "Participants or admins can update game rooms" ON public.game_rooms;
CREATE POLICY "Participants or admins can update game rooms"
  ON public.game_rooms FOR UPDATE TO authenticated
  USING (
    public.is_approved_user() AND (
      auth.uid() = ANY(player_ids)
      OR auth.uid() = ANY(spectator_ids)
      OR host_id = auth.uid()
      OR status = 'lobby'
      OR (settings->>'targetUserId') = auth.uid()::text
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  )
  WITH CHECK (
    public.is_approved_user() AND (
      auth.uid() = ANY(player_ids)
      OR auth.uid() = ANY(spectator_ids)
      OR host_id = auth.uid()
      OR (settings->>'targetUserId') = auth.uid()::text
      OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
    )
  );
