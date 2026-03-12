-- Репост в ленту, сторис (слайды + текст), посты (карусель + видео)
-- Выполните в Supabase Dashboard → SQL Editor

-- Посты: репост и мультимедиа
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS repost_of_id uuid REFERENCES public.posts(id) ON DELETE SET NULL;
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS images text[] DEFAULT '{}';
ALTER TABLE public.posts ADD COLUMN IF NOT EXISTS video_url text;
CREATE INDEX IF NOT EXISTS idx_posts_repost_of ON public.posts(repost_of_id) WHERE repost_of_id IS NOT NULL;

-- Истории: текст и слайды (один ряд — одна «история» с несколькими слайдами)
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS text text;
-- Слайды храним как JSONB: [{ "image": "url", "text": "..." }, ...]; порядок по индексу
ALTER TABLE public.stories ADD COLUMN IF NOT EXISTS slides jsonb DEFAULT '[]';
-- Для обратной совместимости: если slides пустой и image задан — считаем один слайд
COMMENT ON COLUMN public.stories.slides IS 'Array of { image?, video?, text? } in order';

-- Опросы в сообщениях
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS poll jsonb;
COMMENT ON COLUMN public.messages.poll IS '{"question":"...","options":["A","B"],"votes":{"0":["uid"],"1":["uid"]}}';
