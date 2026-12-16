/**
 * Instagram report: period totals vs the previous period, follower growth
 * against the goal, top posts, best format, and rule-based findings.
 * Pure: same input → same report. Used by the admin page, the cron's
 * Telegram digest and the JSON endpoint Claude reads for the daily review.
 *
 * Numbers come only from the API rows; findings are fixed rules over them
 * (no model writes or rounds a figure here).
 */
import { addDays, daysBetween, tashkentDay } from "./dates";
import type { IgDay, IgMedia } from "./types";

export type Period = "day" | "week" | "month";
export const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7, month: 28 };
export const PERIOD_LABEL: Record<Period, string> = { day: "день", week: "неделя", month: "28 дней" };

const SUM_KEYS = [
  "reach",
  "views",
  "accounts_engaged",
  "total_interactions",
  "likes",
  "comments",
  "saves",
  "shares",
  "profile_links_taps",
  "follows",
  "unfollows",
] as const;
export type SumKey = (typeof SUM_KEYS)[number];
export type Totals = Record<SumKey, number | null>;

export interface Goal {
  followers: number;
  by: string; // YYYY-MM-DD
}

export interface Finding {
  level: "good" | "warn" | "bad" | "info";
  text: string;
}

export interface TopPost {
  id: string;
  permalink: string | null;
  caption: string;
  format: string;
  posted_at: string;
  views: number | null;
  reach: number | null;
  interactions: number | null;
  saves: number | null;
  shares: number | null;
  er: number | null;
}

export interface FormatStat {
  format: string;
  posts: number;
  medianReach: number | null;
  medianEr: number | null;
}

export interface IgReport {
  period: Period;
  from: string;
  to: string;
  generatedFor: string;
  lastCollected: string | null;
  followers: number | null;
  followersDelta: number | null;
  totals: Totals;
  previous: Totals;
  /** total_interactions / reach over the period (sum of daily values). */
  er: number | null;
  postsInPeriod: number;
  goal: Goal & { daysLeft: number; needPerDay: number | null; pacePerDay: number | null; onTrack: boolean | null };
  top: TopPost[];
  formats: FormatStat[];
  findings: Finding[];
  series: { day: string; followers: number | null; reach: number | null; views: number | null; interactions: number | null }[];
}

export const FORMAT_LABEL: Record<string, string> = {
  REELS: "Reels",
  CAROUSEL_ALBUM: "Карусель",
  IMAGE: "Фото",
  VIDEO: "Видео",
  STORY: "Сторис",
};

export function formatOf(m: Pick<IgMedia, "media_type" | "media_product_type">): string {
  if (m.media_product_type === "REELS") return "REELS";
  if (m.media_product_type === "STORY") return "STORY";
  return m.media_type ?? "IMAGE";
}

function sum(days: IgDay[], key: SumKey): number | null {
  let s = 0;
  let any = false;
  for (const d of days) {
    const v = d[key];
    if (typeof v === "number") {
      s += v;
      any = true;
    }
  }
  return any ? s : null;
}

function totals(days: IgDay[]): Totals {
  return Object.fromEntries(SUM_KEYS.map((k) => [k, sum(days, k)])) as Totals;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function interactionsOf(m: IgMedia): number | null {
  if (m.total_interactions != null) return m.total_interactions;
  const parts = [m.likes, m.comments, m.saves, m.shares].filter((x): x is number => typeof x === "number");
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}

/** Followers on the last day ≤ `day` that has a snapshot. */
function followersAt(days: IgDay[], day: string): number | null {
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].day <= day && days[i].followers_count != null) return days[i].followers_count;
  }
  return null;
}

export function pctChange(cur: number | null, prev: number | null): number | null {
  if (cur == null || prev == null || prev === 0) return null;
  return (cur - prev) / prev;
}

export function buildReport(
  daysIn: IgDay[],
  media: IgMedia[],
  period: Period,
  opts: { now?: number; goal?: Goal } = {},
): IgReport {
  const now = opts.now ?? Date.now();
  const goal = opts.goal ?? { followers: 10_000, by: "2027-03-31" };
  const days = [...daysIn].sort((a, b) => a.day.localeCompare(b.day));
  const n = PERIOD_DAYS[period];
  const today = tashkentDay(now);
  const to = addDays(today, -1);
  const from = addDays(to, -(n - 1));
  const prevTo = addDays(from, -1);
  const prevFrom = addDays(prevTo, -(n - 1));

  const cur = days.filter((d) => d.day >= from && d.day <= to);
  const prev = days.filter((d) => d.day >= prevFrom && d.day <= prevTo);
  const t = totals(cur);
  const p = totals(prev);

  const followers = followersAt(days, to);
  const followersBefore = followersAt(days, prevTo);
  const followersDelta = followers != null && followersBefore != null ? followers - followersBefore : null;

  // Pace: follower change over the last 7 snapshot days we actually have.
  const snaps = days.filter((d) => d.followers_count != null && d.day <= to);
  let pacePerDay: number | null = null;
  if (snaps.length >= 2) {
    const last = snaps[snaps.length - 1];
    const firstIdx = snaps.findIndex((d) => daysBetween(d.day, last.day) <= 7);
    const first = snaps[firstIdx];
    const span = daysBetween(first.day, last.day);
    if (span > 0) pacePerDay = (last.followers_count! - first.followers_count!) / span;
  }
  const daysLeft = Math.max(0, daysBetween(today, goal.by));
  const needPerDay = followers != null && daysLeft > 0 ? Math.max(0, (goal.followers - followers) / daysLeft) : null;
  const onTrack = needPerDay != null && pacePerDay != null ? pacePerDay >= needPerDay : null;

  const fromMs = Date.parse(`${from}T00:00:00+05:00`);
  const toMs = Date.parse(`${addDays(to, 1)}T00:00:00+05:00`);
  const postsInPeriod = media.filter((m) => {
    const t0 = Date.parse(m.posted_at);
    return t0 >= fromMs && t0 < toMs;
  }).length;

  // Top posts: the last 30 days, by interactions then views.
  const recent = media.filter((m) => now - Date.parse(m.posted_at) <= 30 * 86_400_000);
  const top: TopPost[] = recent
    .map((m) => {
      const inter = interactionsOf(m);
      return {
        id: m.id,
        permalink: m.permalink,
        caption: (m.caption ?? "").split("\n")[0].slice(0, 90),
        format: formatOf(m),
        posted_at: m.posted_at,
        views: m.views,
        reach: m.reach,
        interactions: inter,
        saves: m.saves,
        shares: m.shares,
        er: inter != null && m.reach ? inter / m.reach : null,
      };
    })
    .sort((a, b) => (b.interactions ?? -1) - (a.interactions ?? -1) || (b.views ?? -1) - (a.views ?? -1))
    .slice(0, 5);

  const byFormat = new Map<string, IgMedia[]>();
  for (const m of recent) byFormat.set(formatOf(m), [...(byFormat.get(formatOf(m)) ?? []), m]);
  const formats: FormatStat[] = [...byFormat.entries()]
    .map(([format, ms]) => ({
      format,
      posts: ms.length,
      medianReach: median(ms.map((m) => m.reach).filter((x): x is number => x != null)),
      medianEr: median(
        ms
          .map((m) => {
            const i = interactionsOf(m);
            return i != null && m.reach ? i / m.reach : null;
          })
          .filter((x): x is number => x != null),
      ),
    }))
    .sort((a, b) => (b.medianReach ?? -1) - (a.medianReach ?? -1));

  const er = t.total_interactions != null && t.reach ? t.total_interactions / t.reach : null;
  const lastCollected = days.reduce<string | null>((acc, d) => (d.collected_at && (!acc || d.collected_at > acc) ? d.collected_at : acc), null);

  const report: IgReport = {
    period,
    from,
    to,
    generatedFor: today,
    lastCollected,
    followers,
    followersDelta,
    totals: t,
    previous: p,
    er,
    postsInPeriod,
    goal: { ...goal, daysLeft, needPerDay, pacePerDay, onTrack },
    top,
    formats,
    findings: [],
    series: days
      .filter((d) => d.day >= addDays(to, -29) && d.day <= to)
      .map((d) => ({ day: d.day, followers: d.followers_count, reach: d.reach, views: d.views, interactions: d.total_interactions })),
  };
  report.findings = findings(report, recent, now);
  return report;
}

const pct = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%`;
const num = (x: number) => Math.round(x).toLocaleString("ru-RU");

function findings(r: IgReport, recent: IgMedia[], now: number): Finding[] {
  const out: Finding[] = [];

  if (!r.lastCollected) {
    out.push({ level: "bad", text: "Данных ещё нет: сбор не запускался или Instagram не подключён." });
    return out;
  }
  if (now - Date.parse(r.lastCollected) > 36 * 3600_000) {
    out.push({ level: "bad", text: `Данные устарели: последний сбор ${r.lastCollected.slice(0, 10)}. Проверьте крон и токен.` });
  }

  const g = r.goal;
  if (r.followers != null) {
    if (g.onTrack === true) {
      out.push({ level: "good", text: `Темп ${num(g.pacePerDay!)} подписч./день — успеваем к цели ${num(g.followers)} к ${g.by}.` });
    } else if (g.needPerDay != null) {
      const pace = g.pacePerDay != null ? `${g.pacePerDay.toFixed(1)}` : "пока не измерен";
      out.push({
        level: g.pacePerDay == null ? "info" : "bad",
        text: `До цели ${num(g.followers)} к ${g.by} нужно +${Math.ceil(g.needPerDay)} подписч./день, текущий темп — ${pace}.`,
      });
    }
  }

  const reachCh = pctChange(r.totals.reach, r.previous.reach);
  if (reachCh != null && Math.abs(reachCh) >= 0.2) {
    out.push({
      level: reachCh > 0 ? "good" : "warn",
      text: `Охват ${pct(reachCh)} к прошлому периоду (${num(r.totals.reach!)} против ${num(r.previous.reach!)}).`,
    });
  }

  if (r.er != null) {
    if (r.er < 0.01) out.push({ level: "warn", text: `Вовлечённость ${(r.er * 100).toFixed(1)}% от охвата — ниже 1%: хуки и CTA слабые.` });
    else if (r.er >= 0.05) out.push({ level: "good", text: `Вовлечённость ${(r.er * 100).toFixed(1)}% от охвата — сильный результат.` });
  }

  if (r.totals.follows != null && r.totals.unfollows != null && r.totals.unfollows > r.totals.follows) {
    out.push({ level: "bad", text: `Отписок (${r.totals.unfollows}) больше, чем подписок (${r.totals.follows}).` });
  }

  const week = recent.filter((m) => now - Date.parse(m.posted_at) <= 7 * 86_400_000).length;
  if (week < 3) out.push({ level: "warn", text: `За 7 дней ${week} публ. — для роста нужно минимум 3–5 в неделю.` });

  const withReach = r.formats.filter((f) => f.medianReach != null && f.posts >= 2);
  if (withReach.length >= 2) {
    const [best, second] = withReach;
    out.push({
      level: "info",
      text: `Лучший формат по медиане охвата — ${FORMAT_LABEL[best.format] ?? best.format} (${num(best.medianReach!)} против ${num(second.medianReach!)} у «${FORMAT_LABEL[second.format] ?? second.format}»).`,
    });
  }

  const saver = [...recent].filter((m) => (m.saves ?? 0) + (m.shares ?? 0) > 0).sort((a, b) => (b.saves ?? 0) + (b.shares ?? 0) - ((a.saves ?? 0) + (a.shares ?? 0)))[0];
  if (saver) {
    const cap = (saver.caption ?? "").split("\n")[0].slice(0, 60) || saver.id;
    out.push({ level: "info", text: `Больше всего сохранений и репостов — «${cap}» (${saver.saves ?? 0} сохр., ${saver.shares ?? 0} репост.). Тему стоит развить.` });
  }
  return out;
}

const ICON: Record<Finding["level"], string> = { good: "✅", warn: "⚠️", bad: "🔴", info: "💡" };

function line(label: string, cur: number | null, prev: number | null): string {
  if (cur == null) return `${label}: —`;
  const ch = pctChange(cur, prev);
  return `${label}: ${num(cur)}${ch != null ? ` (${pct(ch)})` : ""}`;
}

/** Plain-text report (Telegram HTML-safe after escaping, also fine as Markdown). */
export function reportText(r: IgReport): string {
  const head = `Instagram · ${PERIOD_LABEL[r.period]} ${r.from === r.to ? r.to : `${r.from} — ${r.to}`}`;
  const fol =
    r.followers != null
      ? `Подписчики: ${num(r.followers)}${r.followersDelta != null ? ` (${r.followersDelta >= 0 ? "+" : ""}${r.followersDelta})` : ""}`
      : "Подписчики: —";
  const lines = [
    head,
    "",
    fol,
    line("Охват", r.totals.reach, r.previous.reach),
    line("Просмотры", r.totals.views, r.previous.views),
    line("Взаимодействия", r.totals.total_interactions, r.previous.total_interactions),
    line("Переходы по ссылкам", r.totals.profile_links_taps, r.previous.profile_links_taps),
    `ER: ${r.er != null ? `${(r.er * 100).toFixed(1)}%` : "—"} · публикаций: ${r.postsInPeriod}`,
  ];
  if (r.top.length) {
    lines.push("", "Топ постов (30 дней):");
    r.top.slice(0, 3).forEach((p, i) => lines.push(`${i + 1}. ${p.caption || FORMAT_LABEL[p.format] || p.format} — ${p.interactions ?? "—"} взаим., охват ${p.reach ?? "—"}`));
  }
  if (r.findings.length) {
    lines.push("", "Выводы:");
    for (const f of r.findings) lines.push(`${ICON[f.level]} ${f.text}`);
  }
  return lines.join("\n");
}
