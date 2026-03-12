-- Если сохранение профиля падает с RLS: выполните в Supabase Dashboard → SQL Editor
-- Удаляет старые политики и создаёт заново (чтобы пользователь мог создать запись в public.users при первом входе)

DROP POLICY IF EXISTS "users_select" ON public.users;
DROP POLICY IF EXISTS "users_insert" ON public.users;
DROP POLICY IF EXISTS "users_update" ON public.users;

CREATE POLICY "users_select" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "users_insert" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "users_update" ON public.users FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
