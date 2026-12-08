import type { PricingResult } from "./types";

const QUOTE_STEP_USD = 50;

/**
 * Единая цена для клиента: середина показанной вилки, округлённая до $50.
 * Одна и та же цифра идёт в заявку, Telegram, запись КП и в PDF («ВАША ЦЕНА»),
 * поэтому клиент нигде не видит другую сумму, чем ту, что лежит внутри вилки.
 */
export function quotedPrice(p: Pick<PricingResult, "totalMin" | "totalMax">): number {
  return Math.round((p.totalMin + p.totalMax) / 2 / QUOTE_STEP_USD) * QUOTE_STEP_USD;
}

/** Справочный курс сум за $1, если в настройках курса нет (§7). */
export const DEFAULT_FX_RATE = 12_000;

/** «12 650 000» — сумма в сумах с неразрывными пробелами, как в КП. */
export function formatUzs(n: number): string {
  return Math.round(n).toLocaleString("ru-RU").replace(/\s/g, "\u00a0");
}
