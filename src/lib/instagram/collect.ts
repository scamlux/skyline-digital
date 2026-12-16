/**
 * One collection pass (cron once a day, or «Обновить» in /admin/instagram):
 *   1. profile → followers/following/posts, stored on yesterday's row;
 *   2. account insights for yesterday plus any missing day of the last
 *      `backfillDays` (the API keeps ~90 days, so the first run fills history);
 *   3. recent posts and their cumulative insights.
 * Read-only towards Instagram. Storage is injected so the pass is unit-tested.
 */
import { addDays, dayStartUnix, tashkentDay } from "./dates";
import {
  fetchDayInsights,
  fetchMediaInsights,
  fetchProfile,
  fetchRecentMedia,
  GraphError,
  type Fetch,
  type GraphConfig,
} from "./graph";
import type { IgDay, IgMedia } from "./types";

export interface IgStore {
  existingDays(from: string, to: string): Promise<Set<string>>;
  upsertDay(row: Partial<IgDay> & { day: string }): Promise<void>;
  upsertMedia(rows: IgMedia[]): Promise<void>;
}

export interface CollectOptions {
  now?: number;
  backfillDays?: number;
  mediaLimit?: number;
  fetchImpl?: Fetch;
}

export interface CollectResult {
  ok: boolean;
  day: string;
  daysCollected: string[];
  media: number;
  mediaErrors: number;
  followers: number | null;
  /** Fatal API problem (token/permission) or the first per-day error. */
  error?: string;
  /** Metrics the API refused for yesterday (e.g. follows under 100 followers). */
  missing: string[];
}

const EMPTY_DAY = {
  reach: null,
  views: null,
  accounts_engaged: null,
  total_interactions: null,
  likes: null,
  comments: null,
  saves: null,
  shares: null,
  profile_links_taps: null,
  follows: null,
  unfollows: null,
};

export async function collectInstagram(cfg: GraphConfig, store: IgStore, opts: CollectOptions = {}): Promise<CollectResult> {
  const now = opts.now ?? Date.now();
  const f = opts.fetchImpl ?? fetch;
  const yesterday = addDays(tashkentDay(now), -1);
  const result: CollectResult = { ok: true, day: yesterday, daysCollected: [], media: 0, mediaErrors: 0, followers: null, missing: [] };

  try {
    const profile = await fetchProfile(cfg, f);
    result.followers = profile.followers_count ?? null;

    // Days to (re)collect: yesterday always (its numbers settle over ~48 h, so
    // the day before is refreshed too), older days only when missing.
    const backfill = Math.max(0, Math.min(opts.backfillDays ?? 30, 89));
    const from = addDays(yesterday, -backfill);
    const have = await store.existingDays(from, yesterday);
    const days = [yesterday, addDays(yesterday, -1)];
    for (let d = addDays(yesterday, -2); d >= from; d = addDays(d, -1)) if (!have.has(d)) days.push(d);

    for (const day of days) {
      const ins = await fetchDayInsights(cfg, dayStartUnix(day), dayStartUnix(addDays(day, 1)), f);
      const row: Partial<IgDay> & { day: string } = { day, ...EMPTY_DAY, ...ins.values, errors: ins.errors, collected_at: new Date(now).toISOString() };
      if (day === yesterday) {
        row.followers_count = profile.followers_count ?? null;
        row.follows_count = profile.follows_count ?? null;
        row.media_count = profile.media_count ?? null;
        result.missing = Object.keys(ins.errors);
      }
      await store.upsertDay(row);
      result.daysCollected.push(day);
    }

    const media = await fetchRecentMedia(cfg, opts.mediaLimit ?? 50, f);
    const rows: IgMedia[] = [];
    for (const m of media) {
      const row: IgMedia = {
        id: m.id,
        media_type: m.media_type ?? null,
        media_product_type: m.media_product_type ?? null,
        caption: m.caption ?? null,
        permalink: m.permalink ?? null,
        thumbnail_url: m.thumbnail_url ?? (m.media_type === "IMAGE" ? (m.media_url ?? null) : null),
        posted_at: m.timestamp,
        views: null,
        reach: null,
        likes: m.like_count ?? null,
        comments: m.comments_count ?? null,
        saves: null,
        shares: null,
        total_interactions: null,
        avg_watch_ms: null,
        insights_at: null,
      };
      try {
        const ins = await fetchMediaInsights(cfg, m, f);
        Object.assign(row, ins, { insights_at: new Date(now).toISOString() });
      } catch (e) {
        if (e instanceof GraphError && e.fatal) throw e;
        result.mediaErrors++;
      }
      rows.push(row);
    }
    if (rows.length) await store.upsertMedia(rows);
    result.media = rows.length;
  } catch (e) {
    result.ok = false;
    result.error = e instanceof Error ? e.message : String(e);
  }
  return result;
}
