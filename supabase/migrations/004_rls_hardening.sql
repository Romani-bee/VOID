-- RLS hardening: replace permissive policies with auth.uid()-based rules and add admin RPCs.
-- Run after 001, 002, 003. Main developer UID must match constants.ts (MAIN_DEVELOPER_UID).

-- Helper: true if current user is main developer or in app_developers
CREATE OR REPLACE FUNCTION public.is_app_developer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() = 'df2d1fcf-bc12-498d-bc3f-a3f711f20616'::uuid
     OR EXISTS (SELECT 1 FROM public.app_developers WHERE uid = auth.uid());
$$;

-- Only main developer (for destructive nuke)
CREATE OR REPLACE FUNCTION public.is_main_developer()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() = 'df2d1fcf-bc12-498d-bc3f-a3f711f20616'::uuid;
$$;

-- Prevent non-admins from changing users.banned via direct UPDATE
CREATE OR REPLACE FUNCTION public.users_guard_banned()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.banned IS DISTINCT FROM NEW.banned AND NOT public.is_app_developer() THEN
    RAISE EXCEPTION 'Only developers can change banned status';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS users_guard_banned_trigger ON public.users;
CREATE TRIGGER users_guard_banned_trigger
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.users_guard_banned();
-- For PostgreSQL < 11 use: FOR EACH ROW EXECUTE PROCEDURE public.users_guard_banned();

-- Drop old permissive policies
DROP POLICY IF EXISTS "users_select" ON public.users;
DROP POLICY IF EXISTS "users_insert" ON public.users;
DROP POLICY IF EXISTS "users_update" ON public.users;
DROP POLICY IF EXISTS "posts_all" ON public.posts;
DROP POLICY IF EXISTS "post_comments_all" ON public.post_comments;
DROP POLICY IF EXISTS "notifications_all" ON public.notifications;
DROP POLICY IF EXISTS "stories_all" ON public.stories;
DROP POLICY IF EXISTS "messages_all" ON public.messages;
DROP POLICY IF EXISTS "groups_all" ON public.groups;
DROP POLICY IF EXISTS "channels_all" ON public.channels;
DROP POLICY IF EXISTS "reports_all" ON public.reports;
DROP POLICY IF EXISTS "typing_all" ON public.typing;

-- users: all authenticated can read (for profiles, chat list); insert own; update own row (trigger blocks banned change)
CREATE POLICY "users_select" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "users_insert" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "users_update" ON public.users FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- messages: only participants can read/write; delete own or any in own chat
CREATE POLICY "messages_select" ON public.messages FOR SELECT TO authenticated
  USING (auth.uid()::text = ANY(participants));
CREATE POLICY "messages_insert" ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND (auth.uid()::text = ANY(participants)));
CREATE POLICY "messages_update" ON public.messages FOR UPDATE TO authenticated
  USING (sender_id = auth.uid()) WITH CHECK (sender_id = auth.uid());
CREATE POLICY "messages_delete" ON public.messages FOR DELETE TO authenticated
  USING (sender_id = auth.uid() OR auth.uid()::text = ANY(participants));

-- groups: members and creator can read; only creator can insert/update/delete
CREATE POLICY "groups_select" ON public.groups FOR SELECT TO authenticated
  USING (auth.uid()::text = ANY(member_ids) OR created_by = auth.uid());
CREATE POLICY "groups_insert" ON public.groups FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "groups_update" ON public.groups FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "groups_delete" ON public.groups FOR DELETE TO authenticated USING (created_by = auth.uid());

-- channels: subscribers and admins can read; creator/admins can update
CREATE POLICY "channels_select" ON public.channels FOR SELECT TO authenticated
  USING (auth.uid()::text = ANY(subscriber_ids) OR created_by = auth.uid() OR auth.uid()::text = ANY(admin_ids));
CREATE POLICY "channels_insert" ON public.channels FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "channels_update" ON public.channels FOR UPDATE TO authenticated
  USING (created_by = auth.uid() OR auth.uid()::text = ANY(admin_ids)) WITH CHECK (true);
CREATE POLICY "channels_delete" ON public.channels FOR DELETE TO authenticated USING (created_by = auth.uid());

-- posts: all read; author can insert/update/delete
CREATE POLICY "posts_select" ON public.posts FOR SELECT TO authenticated USING (true);
CREATE POLICY "posts_insert" ON public.posts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "posts_update" ON public.posts FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "posts_delete" ON public.posts FOR DELETE TO authenticated USING (user_id = auth.uid());

-- post_comments: all read; author can insert/update/delete
CREATE POLICY "post_comments_select" ON public.post_comments FOR SELECT TO authenticated USING (true);
CREATE POLICY "post_comments_insert" ON public.post_comments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "post_comments_update" ON public.post_comments FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "post_comments_delete" ON public.post_comments FOR DELETE TO authenticated USING (user_id = auth.uid());

-- notifications: own only for select/update/delete; anyone can insert (to send to user_id)
CREATE POLICY "notifications_select" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "notifications_insert" ON public.notifications FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "notifications_update" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "notifications_delete" ON public.notifications FOR DELETE TO authenticated USING (user_id = auth.uid());

-- stories: all read; author can insert/update/delete
CREATE POLICY "stories_select" ON public.stories FOR SELECT TO authenticated USING (true);
CREATE POLICY "stories_insert" ON public.stories FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "stories_update" ON public.stories FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "stories_delete" ON public.stories FOR DELETE TO authenticated USING (user_id = auth.uid());

-- reports: anyone can insert own; only developers can select
CREATE POLICY "reports_select" ON public.reports FOR SELECT TO authenticated USING (public.is_app_developer());
CREATE POLICY "reports_insert" ON public.reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid());

-- typing: ephemeral; allow authenticated read/write (participant check would require parsing chat_id)
CREATE POLICY "typing_select" ON public.typing FOR SELECT TO authenticated USING (true);
CREATE POLICY "typing_insert" ON public.typing FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "typing_update" ON public.typing FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "typing_delete" ON public.typing FOR DELETE TO authenticated USING (true);

-- Admin RPC: set user banned (developers only)
CREATE OR REPLACE FUNCTION public.admin_set_user_banned(target_id uuid, banned boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_app_developer() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  UPDATE public.users SET banned = admin_set_user_banned.banned WHERE id = target_id;
END;
$$;

-- Admin RPC: delete one message (developers only; e.g. dev panel)
CREATE OR REPLACE FUNCTION public.admin_delete_message(msg_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_app_developer() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  DELETE FROM public.messages WHERE id = msg_id;
END;
$$;

-- Admin RPC: nuke (main developer only) — use with extreme care
CREATE OR REPLACE FUNCTION public.admin_nuke(keep_uids uuid[] DEFAULT ARRAY[]::uuid[])
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_main_developer() THEN
    RAISE EXCEPTION 'Forbidden: main developer only';
  END IF;
  DELETE FROM public.messages;
  DELETE FROM public.post_comments;
  DELETE FROM public.posts;
  DELETE FROM public.notifications;
  DELETE FROM public.stories;
  DELETE FROM public.typing;
  DELETE FROM public.groups;
  DELETE FROM public.channels;
  DELETE FROM public.reports;
  IF array_length(keep_uids, 1) IS NOT NULL THEN
    DELETE FROM public.users WHERE id != ALL(keep_uids);
  END IF;
END;
$$;
