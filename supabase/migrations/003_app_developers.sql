-- Таблица разработчиков, назначаемых главным разработчиком из приложения.
-- Главный разработчик задаётся в коде (MAIN_DEVELOPER_UID); только он может добавлять/удалять записи.
--
-- Как выполнить: скопируйте ВЕСЬ текст этого файла (от CREATE TABLE до последней точки с запятой)
-- и вставьте в Supabase Dashboard → SQL Editor → New query, затем нажмите Run.
-- Не вставляйте путь к файлу (supabase/migrations/...) — только содержимое.

CREATE TABLE IF NOT EXISTS public.app_developers (
  uid uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_app_developers_uid ON public.app_developers(uid);

ALTER TABLE public.app_developers ENABLE ROW LEVEL SECURITY;

-- Все авторизованные могут читать (нужно для проверки isDeveloper и отображения значков).
CREATE POLICY "app_developers_select" ON public.app_developers
  FOR SELECT TO authenticated USING (true);

-- Только главный разработчик может добавлять и удалять (UID из constants.ts).
CREATE POLICY "app_developers_insert" ON public.app_developers
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = 'df2d1fcf-bc12-498d-bc3f-a3f711f20616'::uuid);

CREATE POLICY "app_developers_delete" ON public.app_developers
  FOR DELETE TO authenticated
  USING (auth.uid() = 'df2d1fcf-bc12-498d-bc3f-a3f711f20616'::uuid);
