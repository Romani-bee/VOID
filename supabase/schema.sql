-- Миграция с Firestore на Supabase (PostgreSQL)
-- Выполните в SQL Editor в Supabase Dashboard или через supabase db push

-- Включить расширение для UUID (если нужны автогенерируемые id)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Пользователи (id = uid из Auth)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  username TEXT UNIQUE,
  photo_url TEXT,
  bio TEXT,
  birthday TEXT,
  last_seen TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  blocked TEXT[] DEFAULT '{}',
  banned BOOLEAN DEFAULT false,
  pinned_chats TEXT[] DEFAULT '{}',
  contact_overrides JSONB DEFAULT '{}',
  fcm_token TEXT,
  fcm_token_updated_at TIMESTAMPTZ,
  is_online BOOLEAN
);

-- Посты
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  text TEXT,
  image TEXT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT,
  user_photo TEXT,
  user_username TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  client_created_at BIGINT,
  likes INT DEFAULT 0,
  liked_by TEXT[] DEFAULT '{}',
  comments_count INT DEFAULT 0
);

-- Комментарии к постам (в Firestore — подколлекция posts/{id}/comments)
CREATE TABLE IF NOT EXISTS post_comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE,
  text TEXT,
  user_id TEXT,
  user_name TEXT,
  user_photo TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Сообщения
CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chat_id TEXT NOT NULL,
  participants TEXT[] DEFAULT '{}',
  text TEXT,
  image TEXT,
  file_url TEXT,
  file_name TEXT,
  file_mime TEXT,
  file_size BIGINT,
  video_url TEXT,
  sender_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  client_created_at BIGINT,
  status TEXT,
  deleted BOOLEAN DEFAULT false,
  edited BOOLEAN DEFAULT false,
  reactions JSONB DEFAULT '{}',
  reply_to JSONB,
  forwarded BOOLEAN DEFAULT false,
  forwarded_from TEXT,
  is_video_circle BOOLEAN,
  pinned BOOLEAN DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_participants ON messages USING GIN(participants);

-- Группы
CREATE TABLE IF NOT EXISTS groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  photo_url TEXT,
  created_by TEXT,
  member_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_groups_member_ids ON groups USING GIN(member_ids);

-- Каналы
CREATE TABLE IF NOT EXISTS channels (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT,
  photo_url TEXT,
  created_by TEXT,
  admin_ids TEXT[] DEFAULT '{}',
  subscriber_ids TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channels_subscriber_ids ON channels USING GIN(subscriber_ids);

-- Истории (24ч)
CREATE TABLE IF NOT EXISTS stories (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id TEXT,
  user_name TEXT,
  user_photo TEXT,
  image TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Тайпинг (кто печатает в чате)
CREATE TABLE IF NOT EXISTS typing (
  chat_id TEXT PRIMARY KEY,
  payload JSONB DEFAULT '{}'
);

-- RLS (Row Level Security) — включить и добавить политики по необходимости
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE stories ENABLE ROW LEVEL SECURITY;
ALTER TABLE typing ENABLE ROW LEVEL SECURITY;

-- Пример: разрешить чтение/запись аутентифицированным (настройте под себя)
CREATE POLICY "Allow all for anon" ON users FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON posts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON post_comments FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON messages FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON groups FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON channels FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON stories FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for anon" ON typing FOR ALL USING (true) WITH CHECK (true);

-- Включить Realtime для подписок (для onSnapshot)
-- В Dashboard: Database → Replication → включить таблицы users, posts, messages, groups, channels, stories, post_comments, typing
