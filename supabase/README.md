# Миграция на Supabase

1. **Создайте проект** на [supabase.com](https://supabase.com), скопируйте URL и anon key.

2. **Переменные окружения** (`.env` в корне проекта):
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```

3. **Выполните миграцию**: в Supabase Dashboard → SQL Editor вставьте и выполните по порядку: `migrations/001_initial_schema.sql`, при необходимости `002_users_rls_ensure.sql`, затем `003_app_developers.sql` (таблица для назначения разработчиков главным из приложения).

4. **Realtime**: в Dashboard → Database → Replication включите репликацию для таблиц: `posts`, `users`, `notifications`, `stories`, `messages`, `groups`, `channels`, `reports`, `typing`, `post_comments`.

5. **Storage**: в Dashboard → Storage создайте бакет `uploads`, при необходимости сделайте его публичным (или настройте RLS).

6. **Google OAuth** (по желанию): в Dashboard → Authentication → Providers включите Google и укажите Client ID/Secret.

После этого приложение работает с Supabase (Auth + Database + Storage) вместо Firebase.
