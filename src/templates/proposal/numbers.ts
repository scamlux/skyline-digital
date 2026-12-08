import { quotedPrice } from "@/lib/pricing/quote";
import type { PricingResult } from "@/lib/pricing/types";
import { urgencyMultipliers } from "@/lib/pricing/rules";

/**
 * Чистые расчёты для PDF-КП: подписи недель, рыночная оценка (§9, слайд 7),
 * единая цена и график оплаты. Без HTML — чтобы всё покрывалось тестами.
 */

const STAGE_COUNT = 4;
const WEEKS_PER_MONTH = 4;
const PAYMENT_STEP_USD = 10;
const SAVING_STEP_USD = 50;

/** Условия после запуска на слайде 8 (не из движка — фиксированная политика студии). */
export const AFTER_LAUNCH = {
  /** Хостинг, домен и SSL со второго года, $/год. */
  yearlyFromSecondYearUsd: 180,
  /** Минимальная цена правки после запуска, $. */
  editFromUsd: 15,
} as const;

/** Ставки команды в Ташкенте, сум/мес (CLAUDE.md §7) и доля занятости на проекте. */
export const MARKET_TEAM = [
  { role: "Проект-менеджер", rate: 15_000_000, load: 0.2 },
  { role: "Разработчик", rate: 15_000_000, load: 1.0 },
  { role: "Дизайнер", rate: 14_000_000, load: 0.3 },
  { role: "Тестировщик", rate: 11_000_000, load: 0.25 },
  { role: "DevOps", rate: 18_000_000, load: 0.15 },
  { role: "Контент-менеджер", rate: 9_400_000, load: 0.25 },
] as const;

export interface MarketRow {
  role: string;
  rate: number;
  load: number;
  months: number;
  sum: number;
}

export interface MarketEstimate {
  rows: MarketRow[];
  /** Надбавка за срочный запуск у рыночной команды, сум (0 — обычный темп). */
  urgencyPremium: number;
  total: number;
  months: number;
}

/** «1 неделя», «2 недели», «5 недель». */
export function weeksPhrase(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} неделя`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} недели`;
  return `${n} недель`;
}

function weekLabel(start: number, end: number): string {
  return start === end ? `Неделя ${start}` : `Недели ${start}–${end}`;
}

/** Делит срок проекта на 4 этапа подряд, без перекрытий и не дальше срока. */
export function stageWeekLabels(weeks: number): string[] {
  const w = Math.max(1, Math.round(weeks));
  return Array.from({ length: STAGE_COUNT }, (_, i) => {
    if (w < STAGE_COUNT) {
      const week = Math.max(1, Math.ceil(((i + 1) * w) / STAGE_COUNT));
      return weekLabel(week, week);
    }
    const start = Math.round((i * w) / STAGE_COUNT) + 1;
    const end = Math.max(start, Math.round(((i + 1) * w) / STAGE_COUNT));
    return weekLabel(start, end);
  });
}

/**
 * Сколько стоил бы проект командой из шести человек по ставкам Ташкента.
 * `weeks` — обычный темп; `urgent` добавляет рынку ту же надбавку, что берём мы,
 * чтобы сравнение было честным (срочность не делает рынок дешевле).
 */
export function marketEstimate(weeks: number, urgent = false): MarketEstimate {
  const months = Math.max(1, Math.round((weeks / WEEKS_PER_MONTH) * 10) / 10);
  const rows = MARKET_TEAM.map((m) => ({
    role: m.role,
    rate: m.rate,
    load: m.load,
    months,
    sum: Math.round(m.rate * m.load * months),
  }));
  const base = rows.reduce((s, r) => s + r.sum, 0);
  const urgencyPremium = urgent ? Math.round(base * (urgencyMultipliers.urgent - 1)) : 0;
  return { rows, urgencyPremium, total: base + urgencyPremium, months };
}

export interface PriceFigures {
  quote: number;
  quoteUzs: number;
  market: MarketEstimate;
  savingPct: number;
  showSaving: boolean;
  /** Рыночная оценка в USD, округлена вверх до $50 — для зачёркнутой цифры. */
  marketUsd: number;
  prepay: number;
  postpay: number;
}

export function priceFigures(
  pricing: Pick<PricingResult, "totalMin" | "totalMax" | "estimatedWeeks"> &
    Partial<Pick<PricingResult, "baseWeeks" | "urgencyAmount">>,
  fxRate: number,
): PriceFigures {
  const quote = quotedPrice(pricing);
  const quoteUzs = quote * fxRate;
  const urgent = (pricing.urgencyAmount ?? 0) > 0;
  const market = marketEstimate(pricing.baseWeeks ?? pricing.estimatedWeeks, urgent);
  const savingPct = Math.max(0, Math.round((1 - quoteUzs / market.total) * 100));
  const prepay = Math.round(quote / 2 / PAYMENT_STEP_USD) * PAYMENT_STEP_USD;
  return {
    quote,
    quoteUzs,
    market,
    savingPct,
    showSaving: savingPct > 0,
    marketUsd: Math.ceil(market.total / fxRate / SAVING_STEP_USD) * SAVING_STEP_USD,
    prepay,
    postpay: quote - prepay,
  };
}
