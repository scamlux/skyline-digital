/** Rows of `ig_daily` / `ig_media` (migration 0016). Null = the API did not give it. */

export const DAY_METRICS = [
  "reach",
  "views",
  "accounts_engaged",
  "total_interactions",
  "likes",
  "comments",
  "saves",
  "shares",
  "profile_links_taps",
] as const;
export type DayMetric = (typeof DAY_METRICS)[number];

export interface IgDay {
  day: string; // YYYY-MM-DD, Tashkent calendar day
  followers_count: number | null;
  follows_count: number | null;
  media_count: number | null;
  reach: number | null;
  views: number | null;
  accounts_engaged: number | null;
  total_interactions: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  profile_links_taps: number | null;
  follows: number | null;
  unfollows: number | null;
  errors?: Record<string, string>;
  collected_at?: string;
}

export interface IgMedia {
  id: string;
  media_type: string | null;
  media_product_type: string | null;
  caption: string | null;
  permalink: string | null;
  thumbnail_url: string | null;
  posted_at: string;
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  saves: number | null;
  shares: number | null;
  total_interactions: number | null;
  avg_watch_ms: number | null;
  insights_at: string | null;
}
