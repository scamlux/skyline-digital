import { quotedPrice } from "@/lib/pricing/quote";

export interface EstimateRecord {
  id: string;
  token: string;
  project_type: string;
  created_at: string;
  pricing_result: { totalMin?: number; totalMax?: number } | null;
  ai_result: { aiSource?: string } | null;
  leads: { lead_number: string | null; client_name: string | null } | null;
  proposals: { version: number; status: string; created_at: string }[] | null;
}

export interface EstimateRow {
  id: string;
  token: string;
  projectType: string;
  date: string;
  client: string;
  quote: number | null;
  range: string;
  aiLabel: "ИИ" | "шаблон" | "—";
  proposal: string;
}

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

/** Строка таблицы «Сметы и КП»: клиент, единая цена, источник текста, последнее КП. */
export function toEstimateRow(e: EstimateRecord): EstimateRow {
  const min = e.pricing_result?.totalMin;
  const max = e.pricing_result?.totalMax;
  const hasRange = typeof min === "number" && typeof max === "number";
  const client = [e.leads?.lead_number, e.leads?.client_name].filter(Boolean).join(" · ") || "—";
  const source = e.ai_result?.aiSource;
  const latest = [...(e.proposals ?? [])].sort((a, b) => b.version - a.version)[0];
  return {
    id: e.id,
    token: e.token,
    projectType: e.project_type,
    date: e.created_at.slice(0, 10),
    client,
    quote: hasRange ? quotedPrice({ totalMin: min, totalMax: max }) : null,
    range: hasRange ? `${usd(min)}–${usd(max)}` : "—",
    aiLabel: source === "model" ? "ИИ" : source === "fallback" ? "шаблон" : "—",
    proposal: latest ? `v${latest.version} · ${latest.status}` : "нет",
  };
}
