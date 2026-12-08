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
