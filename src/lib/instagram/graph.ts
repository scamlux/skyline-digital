/**
 * Read-only Instagram Graph API client for analytics (ADR 0015).
 *
 * Token and account id live only in server env (INSTAGRAM_ACCESS_TOKEN,
 * INSTAGRAM_BUSINESS_ACCOUNT_ID). Nothing here publishes or writes to
 * Instagram. The host is graph.facebook.com for a token issued through
 * Facebook Login (Business account linked to a Page) and graph.instagram.com
 * for a token issued through Instagram Login — set INSTAGRAM_GRAPH_HOST.
 *
 * Metric names follow Graph v25: `impressions` is gone (April 2025), account
 * `views`/`reach`/… use metric_type=total_value. Asking for a metric the
 * account cannot get fails the WHOLE request, so callers try a batch first and
 * fall back to one metric per request.
 */
import { DAY_METRICS, type DayMetric } from "./types";

export interface GraphConfig {
  token: string;
  accountId: string;
  base: string; // https://graph.facebook.com/v25.0
}

export function graphConfig(env: NodeJS.ProcessEnv = process.env): GraphConfig | null {
  const token = env.INSTAGRAM_ACCESS_TOKEN;
  const accountId = env.INSTAGRAM_BUSINESS_ACCOUNT_ID;
  if (!token || !accountId) return null;
  const host = env.INSTAGRAM_GRAPH_HOST || "graph.facebook.com";
  const version = env.INSTAGRAM_GRAPH_VERSION || "v25.0";
  return { token, accountId, base: `https://${host}/${version}` };
}

export type Fetch = typeof fetch;

export class GraphError extends Error {
  constructor(
    message: string,
    readonly code?: number,
    readonly status?: number,
  ) {
    super(message);
  }
  /** Token expired / revoked / missing permission: retrying other metrics won't help. */
  get fatal(): boolean {
    return this.code === 190 || this.code === 10 || this.code === 200 || this.status === 401;
  }
}

async function get<T>(cfg: GraphConfig, path: string, params: Record<string, string>, f: Fetch): Promise<T> {
  const qs = new URLSearchParams({ ...params, access_token: cfg.token });
  let res: Response;
  try {
    res = await f(`${cfg.base}/${path}?${qs}`, { signal: AbortSignal.timeout(20_000), cache: "no-store" });
  } catch (e) {
    throw new GraphError(e instanceof Error ? e.message : String(e));
  }
  const body = (await res.json().catch(() => null)) as
    | (T & { error?: { message?: string; code?: number } })
    | null;
  if (!res.ok || !body || body.error) {
    // Never echo the URL: it carries the token.
    throw new GraphError(body?.error?.message ?? `Graph API ${res.status}`, body?.error?.code, res.status);
  }
  return body;
}

export interface Profile {
  username?: string;
  followers_count?: number;
  follows_count?: number;
  media_count?: number;
}

export function fetchProfile(cfg: GraphConfig, f: Fetch = fetch): Promise<Profile> {
  return get<Profile>(cfg, cfg.accountId, { fields: "username,followers_count,follows_count,media_count" }, f);
}

type InsightRow = {
  name: string;
  total_value?: { value?: number; breakdowns?: { results?: { dimension_values: string[]; value: number }[] }[] };
  values?: { value: number }[];
};

export interface DayInsights {
  values: Partial<Record<DayMetric | "follows" | "unfollows", number>>;
  errors: Record<string, string>;
}

/** Account insights for [since, until) (unix seconds), summed by the API. */
export async function fetchDayInsights(
  cfg: GraphConfig,
  since: number,
  until: number,
  f: Fetch = fetch,
): Promise<DayInsights> {
  const out: DayInsights = { values: {}, errors: {} };
  const base = { period: "day", metric_type: "total_value", since: String(since), until: String(until) };
  const take = (rows: InsightRow[]) => {
    for (const r of rows) {
      const v = r.total_value?.value ?? r.values?.[0]?.value;
      if (typeof v === "number") out.values[r.name as DayMetric] = v;
    }
  };

  try {
    take((await get<{ data: InsightRow[] }>(cfg, `${cfg.accountId}/insights`, { ...base, metric: DAY_METRICS.join(",") }, f)).data);
  } catch (e) {
    if (e instanceof GraphError && e.fatal) throw e;
    for (const m of DAY_METRICS) {
      try {
        take((await get<{ data: InsightRow[] }>(cfg, `${cfg.accountId}/insights`, { ...base, metric: m }, f)).data);
      } catch (err) {
        if (err instanceof GraphError && err.fatal) throw err;
        out.errors[m] = err instanceof Error ? err.message : String(err);
      }
    }
  }

  // Not returned for accounts under 100 followers: expected, kept as an error note.
  try {
    const r = await get<{ data: InsightRow[] }>(
      cfg,
      `${cfg.accountId}/insights`,
      { ...base, metric: "follows_and_unfollows", breakdown: "follow_type" },
      f,
    );
    for (const res of r.data[0]?.total_value?.breakdowns?.[0]?.results ?? []) {
      const kind = res.dimension_values[0];
      if (kind === "FOLLOWER") out.values.follows = res.value;
      if (kind === "NON_FOLLOWER") out.values.unfollows = res.value;
    }
  } catch (e) {
    if (e instanceof GraphError && e.fatal) throw e;
    out.errors.follows_and_unfollows = e instanceof Error ? e.message : String(e);
  }
  return out;
}

export interface MediaItem {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
}

export async function fetchRecentMedia(cfg: GraphConfig, limit = 50, f: Fetch = fetch): Promise<MediaItem[]> {
  const r = await get<{ data: MediaItem[] }>(
    cfg,
    `${cfg.accountId}/media`,
    {
      fields: "id,caption,media_type,media_product_type,permalink,thumbnail_url,media_url,timestamp,like_count,comments_count",
      limit: String(Math.min(limit, 100)),
    },
    f,
  );
  return r.data ?? [];
}

const MEDIA_METRICS: Record<"reel" | "feed", string[][]> = {
  reel: [
    ["views", "reach", "likes", "comments", "saved", "shares", "total_interactions", "ig_reels_avg_watch_time"],
    ["reach", "likes", "comments", "saved", "shares"],
  ],
  feed: [
    ["views", "reach", "likes", "comments", "saved", "shares", "total_interactions"],
    ["reach", "likes", "comments", "saved", "shares"],
  ],
};

export type MediaInsights = Partial<{
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
  total_interactions: number;
  avg_watch_ms: number;
}>;

export async function fetchMediaInsights(
  cfg: GraphConfig,
  media: Pick<MediaItem, "id" | "media_product_type">,
  f: Fetch = fetch,
): Promise<MediaInsights> {
  const kind = media.media_product_type === "REELS" ? "reel" : "feed";
  let last: unknown;
  for (const metrics of MEDIA_METRICS[kind]) {
    try {
      const r = await get<{ data: InsightRow[] }>(cfg, `${media.id}/insights`, { metric: metrics.join(",") }, f);
      const v = (n: string) => {
        const row = r.data.find((d) => d.name === n);
        const x = row?.total_value?.value ?? row?.values?.[0]?.value;
        return typeof x === "number" ? x : undefined;
      };
      const out: MediaInsights = {};
      const set = (k: keyof MediaInsights, x: number | undefined) => {
        if (x !== undefined) out[k] = x;
      };
      set("views", v("views"));
      set("reach", v("reach"));
      set("likes", v("likes"));
      set("comments", v("comments"));
      set("saves", v("saved"));
      set("shares", v("shares"));
      set("total_interactions", v("total_interactions"));
      set("avg_watch_ms", v("ig_reels_avg_watch_time"));
      return out;
    } catch (e) {
      last = e;
      if (e instanceof GraphError && e.fatal) break;
    }
  }
  throw last instanceof Error ? last : new GraphError("no media insights");
}
