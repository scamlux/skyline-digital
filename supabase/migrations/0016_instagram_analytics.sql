-- 0016 — Instagram-аналитика (/admin/instagram, ADR 0015). Только аддитивно.
--
-- ig_daily — один снимок аккаунта на календарный день (Ташкент, UTC+5):
-- подписчики/посты (поля профиля — есть всегда) и дневные инсайты аккаунта
-- (reach/views/… — Graph API отдаёт их только с правом *_manage_insights; часть
-- метрик, например follows_and_unfollows, не отдаётся аккаунтам < 100 подписчиков,
-- тогда колонка остаётся null, а не 0).
create table if not exists public.ig_daily (
  day                 date primary key,
  followers_count     int,
  follows_count       int,
  media_count         int,
  reach               int,
  views               int,
  accounts_engaged    int,
  total_interactions  int,
  likes               int,
  comments            int,
  saves               int,
  shares              int,
  profile_links_taps  int,
  follows             int,
  unfollows           int,
  -- Метрики, которые API отказался отдать за этот день, с текстом ошибки.
  errors              jsonb not null default '{}'::jsonb,
  collected_at        timestamptz not null default now()
);

-- ig_media — посты аккаунта и их последние (накопительные) инсайты.
create table if not exists public.ig_media (
  id                  text primary key,
  media_type          text,            -- IMAGE / VIDEO / CAROUSEL_ALBUM
  media_product_type  text,            -- FEED / REELS / STORY
  caption             text,
  permalink           text,
  thumbnail_url       text,
  posted_at           timestamptz not null,
  views               int,
  reach               int,
  likes               int,
  comments            int,
  saves               int,
  shares              int,
  total_interactions  int,
  avg_watch_ms        int,
  insights_at         timestamptz,
  updated_at          timestamptz not null default now()
);
create index if not exists ig_media_posted_idx on public.ig_media (posted_at desc);

-- RLS включён, политик нет: читает и пишет только service role (админка, крон).
alter table public.ig_daily enable row level security;
alter table public.ig_media enable row level security;
