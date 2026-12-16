import "server-only";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import { esc, sendTelegramMessage } from "@/lib/telegram";
import { collectInstagram, type CollectResult } from "./collect";
import { graphConfig } from "./graph";
import { buildReport, reportText, type Period } from "./report";
import { igGoal, loadIgData, supabaseIgStore } from "./store";

export type RunResult =
  | { ok: false; error: "not_configured"; missing: string[] }
  | { ok: boolean; collect: CollectResult; telegram?: Period };

/** Which Telegram digest is due today (IG_REPORT_TELEGRAM = off | weekly | daily; default off). */
export function digestDue(mode: string | undefined, now: number): Period | null {
  const isMonday = new Date(now + 5 * 3600_000).getUTCDay() === 1;
  if (mode === "daily") return isMonday ? "week" : "day";
  if (mode === "weekly") return isMonday ? "week" : null;
  return null;
}

/** Collect, then (if enabled) send the digest to the leads Telegram chat. */
export async function runInstagramPass(opts: { telegram?: boolean } = {}): Promise<RunResult> {
  const cfg = graphConfig();
  const missing = [
    !cfg && "INSTAGRAM_ACCESS_TOKEN / INSTAGRAM_BUSINESS_ACCOUNT_ID",
    !isSupabaseConfigured() && "Supabase",
  ].filter((x): x is string => Boolean(x));
  if (!cfg || missing.length) return { ok: false, error: "not_configured", missing };

  const db = getSupabaseAdmin();
  const collect = await collectInstagram(cfg, supabaseIgStore(db));
  const now = Date.now();
  const due = opts.telegram ? digestDue(process.env.IG_REPORT_TELEGRAM, now) : null;
  if (due) {
    const { days, media } = await loadIgData(db, now);
    const text = collect.ok
      ? reportText(buildReport(days, media, due, { now, goal: igGoal() }))
      : `Instagram: сбор не удался — ${collect.error}`;
    await sendTelegramMessage(`<b>📊 ${esc(text.split("\n")[0])}</b>\n${esc(text.split("\n").slice(1).join("\n"))}`);
  }
  return { ok: collect.ok, collect, telegram: due ?? undefined };
}
