import { useTranslations } from "next-intl";
import { priceItems } from "@/lib/pricing/items";
import type { PricingResult, ProjectConfiguration } from "@/lib/pricing/types";
import { formatUsd } from "@/lib/utils";

/** Состав цены: те же строки и суммы, что в таблице КП (`priceItems`). */
export function IncludedItems({
  configuration,
  pricing,
}: {
  configuration: ProjectConfiguration;
  pricing: PricingResult;
}) {
  const t = useTranslations("calc");
  return (
    <ul className="text-sm">
      {priceItems(configuration, pricing).map((item) => (
        <li key={`${item.kind}:${item.key}`} className="flex items-baseline justify-between gap-4 py-1.5">
          <span>
            {item.kind === "base"
              ? t("result.baseItem", { type: t(`types.${item.key}.title`) })
              : item.kind === "urgency"
                ? t("result.urgentItem")
                : t(`${item.kind}s.${item.key}`)}
          </span>
          {item.usd !== null && <span className="shrink-0 font-mono">{formatUsd(item.usd)}</span>}
        </li>
      ))}
    </ul>
  );
}
