import type { PricingResult, ProjectConfiguration } from "./types";
import { addons, baseHours, features } from "./rules";
import { roleHoursCost } from "./roles";
import { quotedPrice } from "./quote";

/**
 * Состав цены по позициям: основа + выбранные функции + доп. услуги + срочность.
 * Это ответ на главный вопрос клиента «за что я плачу», поэтому строки всегда
 * складываются ровно в цену КП (`quotedPrice`): копеечное округление вилки
 * уходит в строку «основа», отдельной строки «округление» клиент не видит.
 */
export interface PriceItem {
  kind: "base" | "feature" | "addon" | "urgency";
  /** Ключ каталога; для основы — тип проекта. */
  key: string;
  /** null — позиции есть, но цены строк не показываем (старая смета, другие ставки). */
  usd: number | null;
}

const LINE_STEP_USD = 10;
/** Больше округление вилки дать не может; если разошлось сильнее — каталог уже другой. */
const MAX_ROUNDING_USD = 100;

const round = (n: number) => Math.round(n / LINE_STEP_USD) * LINE_STEP_USD;

export function priceItems(
  configuration: Pick<ProjectConfiguration, "projectType" | "features" | "addons">,
  pricing: Pick<PricingResult, "totalMin" | "totalMax"> & Partial<Pick<PricingResult, "urgencyAmount">>,
): PriceItem[] {
  const quote = quotedPrice(pricing);
  const base = round(roleHoursCost(baseHours[configuration.projectType] ?? baseHours.other));
  const line = (kind: "feature" | "addon", key: string, hours: Parameters<typeof roleHoursCost>[0]) => ({
    kind,
    key,
    usd: round(roleHoursCost(hours)),
  });

  const extras: { kind: PriceItem["kind"]; key: string; usd: number }[] = [
    ...(configuration.features ?? []).filter((k) => features[k]).map((k) => line("feature", k, features[k])),
    ...(configuration.addons ?? []).filter((k) => addons[k]).map((k) => line("addon", k, addons[k])),
  ];
  const urgency = round(pricing.urgencyAmount ?? 0);
  if (urgency > 0) extras.push({ kind: "urgency", key: "urgent", usd: urgency });

  const baseLine = quote - extras.reduce((s, i) => s + i.usd, 0);
  const priced = Math.abs(baseLine - base) <= MAX_ROUNDING_USD;
  const all: PriceItem[] = [{ kind: "base", key: configuration.projectType, usd: baseLine }, ...extras];
  return priced ? all : all.map((i) => ({ ...i, usd: null }));
}
