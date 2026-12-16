import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { IgStore } from "./collect";
import type { IgDay, IgMedia } from "./types";
import { addDays, tashkentDay } from "./dates";

/** Supabase-backed storage for the collector (service role). */
export function supabaseIgStore(db: SupabaseClient): IgStore {
  return {
    async existingDays(from, to) {
      const { data, error } = await db.from("ig_daily").select("day").gte("day", from).lte("day", to);
      if (error) throw new Error(`ig_daily: ${error.message}`);
      return new Set((data ?? []).map((r: { day: string }) => r.day));
    },
    async upsertDay(row) {
      const { error } = await db.from("ig_daily").upsert(row, { onConflict: "day" });
      if (error) throw new Error(`ig_daily: ${error.message}`);
    },
    async upsertMedia(rows) {
      const stamped = rows.map((r) => ({ ...r, updated_at: new Date().toISOString() }));
      const { error } = await db.from("ig_media").upsert(stamped, { onConflict: "id" });
      if (error) throw new Error(`ig_media: ${error.message}`);
    },
  };
}

/** The last ~90 days and ~100 posts: enough for every period and the 30-day top. */
export async function loadIgData(db: SupabaseClient, now = Date.now()): Promise<{ days: IgDay[]; media: IgMedia[] }> {
  const since = addDays(tashkentDay(now), -90);
  const [d, m] = await Promise.all([
    db.from("ig_daily").select("*").gte("day", since).order("day"),
    db.from("ig_media").select("*").order("posted_at", { ascending: false }).limit(100),
  ]);
  if (d.error) throw new Error(`ig_daily: ${d.error.message}`);
  if (m.error) throw new Error(`ig_media: ${m.error.message}`);
  return { days: (d.data ?? []) as IgDay[], media: (m.data ?? []) as IgMedia[] };
}

/** Goal from env (IG_FOLLOWER_GOAL, IG_GOAL_DATE), default 10 000 by 2027-03-31. */
export function igGoal(env: NodeJS.ProcessEnv = process.env) {
  const n = Number(env.IG_FOLLOWER_GOAL);
  const by = /^\d{4}-\d{2}-\d{2}$/.test(env.IG_GOAL_DATE ?? "") ? env.IG_GOAL_DATE! : "2027-03-31";
  return { followers: Number.isFinite(n) && n > 0 ? n : 10_000, by };
}
