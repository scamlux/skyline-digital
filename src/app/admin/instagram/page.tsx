import Link from "next/link";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import { graphConfig } from "@/lib/instagram/graph";
import { igGoal, loadIgData } from "@/lib/instagram/store";
import { demoIgData } from "@/lib/instagram/demo";
import {
  buildReport,
  FORMAT_LABEL,
  pctChange,
  PERIOD_LABEL,
  reportText,
  type Finding,
  type IgReport,
  type Period,
} from "@/lib/instagram/report";
import type { IgDay, IgMedia } from "@/lib/instagram/types";
import { RefreshButton } from "./RefreshButton";

export const dynamic = "force-dynamic";

const nf = (x: number | null | undefined) => (x == null ? "—" : Math.round(x).toLocaleString("ru-RU"));
const pf = (x: number | null) => (x == null ? "—" : `${(x * 100).toFixed(1)}%`);

function Delta({ cur, prev, abs }: { cur: number | null; prev: number | null; abs?: number | null }) {
  const ch = abs != null ? null : pctChange(cur, prev);
  const v = abs ?? ch;
  if (v == null) return <span className="text-xs text-gray-400">нет сравнения</span>;
  const up = v > 0;
  const text = abs != null ? `${up ? "+" : ""}${nf(abs)}` : `${up ? "+" : ""}${Math.round(v * 100)}%`;
  return (
    <span className={`text-xs font-medium ${v === 0 ? "text-gray-500" : up ? "text-emerald-700" : "text-red-700"}`}>
      {up ? "▲" : v < 0 ? "▼" : "•"} {text} <span className="font-normal text-gray-500">к прошлому периоду</span>
    </span>
  );
}

function Tile({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-3xl font-bold text-gray-900 tabular-nums">{value}</div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

/** Single-series daily chart (line for a level, bars for a daily amount). Native SVG <title> tooltips per point. */
function DailyChart({
  title,
  points,
  kind,
  color,
  unit,
}: {
  title: string;
  points: { day: string; v: number | null }[];
  kind: "line" | "bar";
  color: string;
  unit: string;
}) {
  const W = 560;
  const H = 160;
  const pad = { l: 44, r: 8, t: 10, b: 22 };
  const vals = points.map((p) => p.v).filter((v): v is number => v != null);
  const has = vals.length > 0;
  const min = kind === "bar" ? 0 : Math.min(...vals);
  const max = Math.max(1, ...vals);
  const lo = kind === "line" ? Math.floor(min - (max - min) * 0.1) : 0;
  const hi = max === lo ? lo + 1 : max;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const step = iw / Math.max(1, points.length);
  const x = (i: number) => pad.l + step * i + step / 2;
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
  const line = points
    .map((p, i) => (p.v == null ? null : `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`))
    .filter(Boolean)
    .join(" ");
  const ticks = [lo, Math.round((lo + hi) / 2), hi];

  return (
    <figure className="rounded-xl border border-gray-200 bg-white p-5">
      <figcaption className="mb-2 text-sm font-semibold text-gray-700">{title}</figcaption>
      {!has ? (
        <p className="py-10 text-center text-sm text-gray-400">Нет данных за период</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={title}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e5e7eb" strokeWidth={1} />
              <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fontSize={10} fill="#6b7280">
                {nf(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i % Math.ceil(points.length / 6) === 0 ? (
              <text key={p.day} x={x(i)} y={H - 6} textAnchor="middle" fontSize={10} fill="#6b7280">
                {p.day.slice(8)}.{p.day.slice(5, 7)}
              </text>
            ) : null,
          )}
          {kind === "bar"
            ? points.map((p, i) =>
                p.v == null ? null : (
                  <rect
                    key={p.day}
                    x={x(i) - Math.max(1, step / 2 - 1)}
                    y={y(p.v)}
                    width={Math.max(2, step - 2)}
                    height={Math.max(0, pad.t + ih - y(p.v))}
                    rx={2}
                    fill={color}
                  >
                    <title>{`${p.day}: ${nf(p.v)} ${unit}`}</title>
                  </rect>
                ),
              )
            : (
              <>
                <polyline points={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
                {points.map((p, i) =>
                  p.v == null ? null : (
                    <circle key={p.day} cx={x(i)} cy={y(p.v)} r={step / 2} fill="transparent">
                      <title>{`${p.day}: ${nf(p.v)} ${unit}`}</title>
                    </circle>
                  ),
                )}
              </>
            )}
        </svg>
      )}
    </figure>
  );
}

const FINDING_STYLE: Record<Finding["level"], { cls: string; label: string }> = {
  good: { cls: "border-emerald-200 bg-emerald-50 text-emerald-900", label: "Хорошо" },
  warn: { cls: "border-amber-200 bg-amber-50 text-amber-900", label: "Внимание" },
  bad: { cls: "border-red-200 bg-red-50 text-red-900", label: "Проблема" },
  info: { cls: "border-blue-200 bg-blue-50 text-blue-900", label: "Наблюдение" },
};

function SetupNotice({ missing }: { missing: string[] }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
      <p className="font-semibold">Instagram ещё не подключён: не хватает {missing.join(", ")}.</p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Аккаунт @skylinedigital.uz — профессиональный (Business или Creator).</li>
        <li>
          В Meta for Developers — приложение с правами <code>instagram_business_basic</code> и{" "}
          <code>instagram_business_manage_insights</code> (или <code>instagram_basic</code> + <code>instagram_manage_insights</code>{" "}
          при входе через Facebook). Это бесплатно.
        </li>
        <li>
          В Vercel → Environment Variables: <code>INSTAGRAM_ACCESS_TOKEN</code> (долгоживущий),{" "}
          <code>INSTAGRAM_BUSINESS_ACCOUNT_ID</code>, при токене Instagram Login — ещё <code>INSTAGRAM_GRAPH_HOST=graph.instagram.com</code>;{" "}
          <code>CRON_SECRET</code> для ежедневного сбора.
        </li>
        <li>Применить миграцию <code>0016_instagram_analytics.sql</code> и нажать «Обновить сейчас».</li>
      </ol>
      <p className="mt-2 text-xs">Подробно — docs/adr/0015-instagram-analytics.md.</p>
    </div>
  );
}

function Dashboard({ r, demo }: { r: IgReport; demo: boolean }) {
  const daily = r.series;
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Подписчики" value={nf(r.followers)}>
          <Delta cur={null} prev={null} abs={r.followersDelta} />
        </Tile>
        <Tile label="Охват (сумма дневных)" value={nf(r.totals.reach)}>
          <Delta cur={r.totals.reach} prev={r.previous.reach} />
        </Tile>
        <Tile label="Просмотры" value={nf(r.totals.views)}>
          <Delta cur={r.totals.views} prev={r.previous.views} />
        </Tile>
        <Tile label="Взаимодействия" value={nf(r.totals.total_interactions)}>
          <Delta cur={r.totals.total_interactions} prev={r.previous.total_interactions} />
        </Tile>
        <Tile label="Вовлечённость (ER от охвата)" value={pf(r.er)} />
        <Tile label="Переходы по ссылкам" value={nf(r.totals.profile_links_taps)}>
          <Delta cur={r.totals.profile_links_taps} prev={r.previous.profile_links_taps} />
        </Tile>
        <Tile label="Подписки / отписки" value={`${nf(r.totals.follows)} / ${nf(r.totals.unfollows)}`} />
        <Tile label="Публикаций за период" value={nf(r.postsInPeriod)} />
      </div>

      <section className="mt-6 rounded-xl border border-gray-200 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-700">
            Цель: {nf(r.goal.followers)} подписчиков к {r.goal.by}
          </h2>
          <span className="text-xs text-gray-500">осталось {r.goal.daysLeft} дн.</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
          <div
            className="h-full rounded-full bg-[#1a2238]"
            style={{ width: `${Math.min(100, ((r.followers ?? 0) / r.goal.followers) * 100)}%` }}
          />
        </div>
        <p className="mt-2 text-sm text-gray-600">
          Нужно в среднем <b>+{r.goal.needPerDay != null ? Math.ceil(r.goal.needPerDay) : "—"}</b> в день, текущий темп (7 дней){" "}
          <b>{r.goal.pacePerDay != null ? `${r.goal.pacePerDay >= 0 ? "+" : ""}${r.goal.pacePerDay.toFixed(1)}` : "—"}</b> в день.
          {r.goal.onTrack != null && (
            <span className={`ml-2 rounded px-2 py-0.5 text-xs font-medium ${r.goal.onTrack ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
              {r.goal.onTrack ? "✓ в графике" : "✗ отстаём"}
            </span>
          )}
        </p>
      </section>

      <section className="mt-6">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">Выводы</h2>
        <ul className="space-y-2">
          {r.findings.map((f, i) => (
            <li key={i} className={`rounded-lg border px-4 py-3 text-sm ${FINDING_STYLE[f.level].cls}`}>
              <span className="mr-2 font-semibold">{FINDING_STYLE[f.level].label}:</span>
              {f.text}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <DailyChart title="Подписчики, 30 дней" kind="line" color="#1a2238" unit="подписч." points={daily.map((d) => ({ day: d.day, v: d.followers }))} />
        <DailyChart title="Охват по дням" kind="bar" color="#2563eb" unit="охват" points={daily.map((d) => ({ day: d.day, v: d.reach }))} />
        <DailyChart title="Просмотры по дням" kind="bar" color="#2563eb" unit="просм." points={daily.map((d) => ({ day: d.day, v: d.views }))} />
        <DailyChart title="Взаимодействия по дням" kind="bar" color="#2563eb" unit="взаим." points={daily.map((d) => ({ day: d.day, v: d.interactions }))} />
      </div>

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">Топ постов за 30 дней</h2>
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
                <th className="p-3">Пост</th>
                <th className="p-3">Формат</th>
                <th className="p-3">Дата</th>
                <th className="p-3 text-right">Просмотры</th>
                <th className="p-3 text-right">Охват</th>
                <th className="p-3 text-right">Взаим.</th>
                <th className="p-3 text-right">Сохр.</th>
                <th className="p-3 text-right">Репосты</th>
                <th className="p-3 text-right">ER</th>
              </tr>
            </thead>
            <tbody>
              {r.top.map((p) => (
                <tr key={p.id} className="border-b border-gray-100">
                  <td className="max-w-xs truncate p-3 font-medium text-gray-900">
                    {p.permalink ? (
                      <a href={p.permalink} target="_blank" rel="noreferrer" className="hover:underline">
                        {p.caption || "без подписи"}
                      </a>
                    ) : (
                      p.caption || "без подписи"
                    )}
                  </td>
                  <td className="p-3 text-gray-600">{FORMAT_LABEL[p.format] ?? p.format}</td>
                  <td className="p-3 text-gray-500">{p.posted_at.slice(0, 10)}</td>
                  <td className="p-3 text-right tabular-nums">{nf(p.views)}</td>
                  <td className="p-3 text-right tabular-nums">{nf(p.reach)}</td>
                  <td className="p-3 text-right tabular-nums">{nf(p.interactions)}</td>
                  <td className="p-3 text-right tabular-nums">{nf(p.saves)}</td>
                  <td className="p-3 text-right tabular-nums">{nf(p.shares)}</td>
                  <td className="p-3 text-right tabular-nums">{pf(p.er)}</td>
                </tr>
              ))}
              {r.top.length === 0 && (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-gray-400">
                    За 30 дней публикаций нет
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {r.formats.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Форматы (30 дней, медианы)</h2>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <th className="p-3">Формат</th>
                  <th className="p-3 text-right">Постов</th>
                  <th className="p-3 text-right">Медиана охвата</th>
                  <th className="p-3 text-right">Медиана ER</th>
                </tr>
              </thead>
              <tbody>
                {r.formats.map((f) => (
                  <tr key={f.format} className="border-b border-gray-100">
                    <td className="p-3 font-medium text-gray-900">{FORMAT_LABEL[f.format] ?? f.format}</td>
                    <td className="p-3 text-right tabular-nums">{f.posts}</td>
                    <td className="p-3 text-right tabular-nums">{nf(f.medianReach)}</td>
                    <td className="p-3 text-right tabular-nums">{pf(f.medianEr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">Текст отчёта</h2>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-gray-200 bg-white p-5 font-sans text-sm text-gray-800">
          {(demo ? "[ДЕМО-ДАННЫЕ]\n" : "") + reportText(r)}
        </pre>
      </section>

      <details className="mt-6 rounded-xl border border-gray-200 bg-white p-5 text-sm">
        <summary className="cursor-pointer font-semibold text-gray-700">Таблица по дням (30 дней)</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-gray-500">
                <th className="p-2">День</th>
                <th className="p-2 text-right">Подписчики</th>
                <th className="p-2 text-right">Охват</th>
                <th className="p-2 text-right">Просмотры</th>
                <th className="p-2 text-right">Взаимодействия</th>
              </tr>
            </thead>
            <tbody>
              {[...daily].reverse().map((d) => (
                <tr key={d.day} className="border-t border-gray-100">
                  <td className="p-2">{d.day}</td>
                  <td className="p-2 text-right tabular-nums">{nf(d.followers)}</td>
                  <td className="p-2 text-right tabular-nums">{nf(d.reach)}</td>
                  <td className="p-2 text-right tabular-nums">{nf(d.views)}</td>
                  <td className="p-2 text-right tabular-nums">{nf(d.interactions)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

const PERIODS: Period[] = ["day", "week", "month"];

export default async function InstagramPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; demo?: string }>;
}) {
  const sp = await searchParams;
  const period: Period = PERIODS.includes(sp.period as Period) ? (sp.period as Period) : "week";
  const configured = Boolean(graphConfig());
  const missing = [
    !configured && "токена Instagram",
    !isSupabaseConfigured() && "Supabase",
  ].filter((x): x is string => Boolean(x));
  const demo = process.env.NODE_ENV !== "production" && sp.demo === "1" && missing.length > 0;

  let data: { days: IgDay[]; media: IgMedia[] } | null = null;
  let loadError: string | null = null;
  if (demo) data = demoIgData();
  else if (isSupabaseConfigured()) {
    try {
      data = await loadIgData(getSupabaseAdmin());
    } catch (e) {
      loadError = e instanceof Error ? e.message : String(e);
    }
  }
  const report = data ? buildReport(data.days, data.media, period, { goal: igGoal() }) : null;
  const q = (p: Period) => `/admin/instagram?period=${p}${demo ? "&demo=1" : ""}`;

  return (
    <div className="p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Instagram</h1>
          <p className="mt-1 text-sm text-gray-500">
            @skylinedigital.uz · {report ? `${PERIOD_LABEL[period]}: ${report.from} — ${report.to}` : "аналитика аккаунта"}
            {report?.lastCollected && ` · обновлено ${report.lastCollected.slice(0, 16).replace("T", " ")} UTC`}
          </p>
        </div>
        <RefreshButton disabled={missing.length > 0} />
      </div>

      {demo && (
        <p className="mb-4 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-medium text-violet-900">
          Демо-данные: локальный просмотр без подключённого Instagram. Цифры выдуманы.
        </p>
      )}
      {missing.length > 0 && !demo && <SetupNotice missing={missing} />}
      {loadError && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-900">
          Не удалось прочитать данные: {loadError}. Применена ли миграция 0016?
        </p>
      )}

      {report && (
        <>
          <nav className="mb-5 inline-flex rounded-lg border border-gray-200 bg-white p-1 text-sm" aria-label="Период">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={q(p)}
                aria-current={p === period ? "page" : undefined}
                className={`rounded-md px-3 py-1.5 ${p === period ? "bg-[#1a2238] font-medium text-white" : "text-gray-600 hover:bg-gray-50"}`}
              >
                {p === "day" ? "Вчера" : p === "week" ? "7 дней" : "28 дней"}
              </Link>
            ))}
          </nav>
          <Dashboard r={report} demo={demo} />
        </>
      )}
    </div>
  );
}
