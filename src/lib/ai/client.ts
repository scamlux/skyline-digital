import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { PricingResult, ProjectConfiguration } from "@/lib/pricing/types";
import type { DocLocale } from "@/lib/locale";
import type { ProjectInfo } from "@/lib/validation/estimate";
import { proposalSchema, type Proposal } from "./schema";
import { SYSTEM_PROMPT, buildUserPrompt } from "./prompt";

export const MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";

let cached: OpenAI | null = null;
export function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured");
  }
  cached ??= new OpenAI({ apiKey });
  return cached;
}

/**
 * Generate a structured commercial proposal. The pricing engine result is the
 * source of truth: whatever the model returns for price/timeline.weeks is
 * overwritten with the engine values before returning.
 */
export async function generateProposal(input: {
  configuration: ProjectConfiguration;
  info: ProjectInfo;
  pricing: PricingResult;
  locale: DocLocale;
}): Promise<Proposal> {
  const { withAiGuards, logAiCall, enforceEngineNumbers } = await import("./observability");
  const started = Date.now();

  try {
    // Внутри try: без ключа вызов тоже попадёт в ai_calls как ошибка.
    const client = getClient();
    const completion = await withAiGuards((signal) =>
      client.chat.completions.parse({
        model: MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(input) },
        ],
        response_format: zodResponseFormat(proposalSchema, "proposal"),
        temperature: 0.4,
      }, { signal, maxRetries: 0 }),
    );
    void logAiCall({
      touchpoint: "proposal",
      model: MODEL,
      usage: completion.usage,
      latencyMs: Date.now() - started,
      ok: true,
    });

    const parsed = completion.choices[0]?.message.parsed;
    if (!parsed) {
      throw new Error("Model returned no structured proposal");
    }

    // Валидатор чисел (§8): чужие $-суммы в прозе → официальная вилка движка.
    // Числа (цена, недели, рынок) живут только в движке и подставляются в
    // шаблоне; схема КП их вообще не содержит, так что модели нечего ломать.
    const range = `$${input.pricing.totalMin}–$${input.pricing.totalMax}`;
    const cleaned = enforceEngineNumbers(
      parsed,
      [input.pricing.totalMin, input.pricing.totalMax, input.pricing.total, input.pricing.subtotal],
      range,
    );
    return cleaned;
  } catch (err) {
    void logAiCall({
      touchpoint: "proposal",
      model: MODEL,
      latencyMs: Date.now() - started,
      ok: false,
      error: String(err),
    });
    throw err;
  }
}

const FALLBACK: Record<DocLocale, Omit<Proposal, "projectTitle" | "summary" | "recommendedStack">> = {
  ru: {
    objectives: [],
    whyUs: "Дизайн, разработку и запуск делает одна команда, поэтому вы общаетесь с теми, кто делает проект.",
    nextStep: "Скачайте КП и напишите нам: уточним детали и закрепим состав и цену в договоре.",
  },
  en: {
    objectives: [],
    whyUs: "One team handles design, development and launch, so you talk to the people who do the work.",
    nextStep: "Download the proposal and message us: we will clarify the details and fix the scope and price in a contract.",
  },
  uz: {
    objectives: [],
    whyUs: "Dizayn, ishlab chiqish va ishga tushirishni bitta jamoa bajaradi, siz loyihani qilayotganlar bilan bevosita gaplashasiz.",
    nextStep: "Taklifni yuklab oling va bizga yozing: tafsilotlarni aniqlashtirib, ish hajmi va narxni shartnomada belgilaymiz.",
  },
};

/**
 * Текст без модели. Ничего не сочиняем за клиента: задача — его же описание
 * (может быть пустым), состав и цены в КП всё равно собирает код.
 */
export function fallbackProposal(input: { info: ProjectInfo; locale: DocLocale }): Proposal {
  const { info, locale } = input;
  return {
    projectTitle: info.projectName.trim(),
    summary: info.description?.trim() ?? "",
    recommendedStack: ["Next.js", "TypeScript", "PostgreSQL"],
    ...FALLBACK[locale],
  };
}

export { proposalSchema };
export type { Proposal };
