-- ViseSpace: миграция с Firebase/Firestore на Supabase (PostgreSQL)
-- Выполните в Supabase Dashboard → SQL Editor

-- Расширение для uuid
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Пользователи (профили; id = auth.uid())
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text,
  username text UNIQUE,
  photo_url text,
  bio text,
  birthday text,
  last_seen timestamptz,
  created_at timestamptz DEFAULT now(),
  is_online boolean DEFAULT false,
  blocked text[] DEFAULT '{}',
  pinned_chats text[] DEFAULT '{}',
  contact_overrides jsonb DEFAULT '{}',
  following_ids text[] DEFAULT '{}',
  follower_ids text[] DEFAULT '{}',
  banned boolean DEFAULT false,
  fcm_token text,
  fcm_token_updated_at timestamptz
);

-- Посты ленты
CREATE TABLE IF NOT EXISTS public.posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  text text,
  image text,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_name text,
  user_photo text,
  user_username text,
  created_at timestamptz DEFAULT now(),
  client_created_at bigint,
  likes int DEFAULT 0,
  liked_by text[] DEFAULT '{}',
  comments_count int DEFAULT 0,
  hashtags text[] DEFAULT '{}',
  reactions jsonb DEFAULT '{}'
);

-- Комментарии к постам
CREATE TABLE IF NOT EXISTS public.post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  text text,
  user_id uuid,
  user_name text,
  user_photo text,
  created_at timestamptz DEFAULT now(),
  client_created_at bigint
);

-- Уведомления
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text,
  body text,
  read boolean DEFAULT false,
  chat_id text,
  post_id uuid,
  from_user_id uuid,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);

-- Истории (stories)
CREATE TABLE IF NOT EXISTS public.stories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  image text,
  created_at timestamptz DEFAULT now()
);

-- Сообщения (личные, группы, каналы)
CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id text NOT NULL,
  participants text[] DEFAULT '{}',
  text text,
  image text,
  file_url text,
  file_name text,
  file_mime text,
  file_size bigint,
  video_url text,
  audio_url text,
  sender_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  client_created_at bigint,
  status text DEFAULT 'sent',
  deleted boolean DEFAULT false,
  edited boolean DEFAULT false,
  reactions jsonb DEFAULT '{}',
  reply_to jsonb,
  forwarded boolean DEFAULT false,
  forwarded_from text,
  is_video_circle boolean DEFAULT false,
  pinned boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_messages_chat ON public.messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_participants ON public.messages USING GIN(participants);

-- Группы
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  photo_url text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  member_ids text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_groups_member_ids ON public.groups USING GIN(member_ids);

-- Каналы
CREATE TABLE IF NOT EXISTS public.channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  photo_url text,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  admin_ids text[] DEFAULT '{}',
  subscriber_ids text[] DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channels_subscriber_ids ON public.channels USING GIN(subscriber_ids);

-- Жалобы (reports)
CREATE TABLE IF NOT EXISTS public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  type text NOT NULL,
  target_id text NOT NULL,
  reason text,
  comment text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports(created_at DESC);

-- Индикаторы набора (typing); chat_id — ключ чата
CREATE TABLE IF NOT EXISTS public.typing (
  chat_id text PRIMARY KEY,
  payload jsonb DEFAULT '{}'
);

-- RLS: включить для всех таблиц
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.typing ENABLE ROW LEVEL SECURITY;

-- Политики: разрешить чтение/запись авторизованным (можно ужесточить под свою логику)
CREATE POLICY "users_select" ON public.users FOR SELECT TO authenticated USING (true);
CREATE POLICY "users_insert" ON public.users FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "users_update" ON public.users FOR UPDATE TO authenticated USING (true);

CREATE POLICY "posts_all" ON public.posts FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "post_comments_all" ON public.post_comments FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "notifications_all" ON public.notifications FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "stories_all" ON public.stories FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "messages_all" ON public.messages FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "groups_all" ON public.groups FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "channels_all" ON public.channels FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "reports_all" ON public.reports FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "typing_all" ON public.typing FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Realtime: в Dashboard → Database → Replication включите таблицы posts, users, notifications, stories, messages, groups, channels, reports, typing, post_comments для realtime.

-- Storage: создайте бакет "uploads" в Dashboard → Storage, сделайте его публичным (или настройте RLS под auth.uid()).
