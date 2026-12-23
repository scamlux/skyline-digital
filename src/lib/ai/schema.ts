import { z } from "zod";
import type { DocLocale } from "@/lib/locale";

/**
 * Что пишет модель для сметы и КП. Только слова о задаче клиента.
 *
 * Состав работ, цены, сроки, «что не входит» и «что нужно от вас» собирает код
 * из заказа (src/templates/proposal/data.ts), поэтому модель не может пообещать
 * лишнего, а без неё КП остаётся полным.
 */
export const proposalSchema = z.object({
  projectTitle: z.string(),
  summary: z.string(),
  objectives: z.array(z.string()).min(2).max(4),
  recommendedStack: z.array(z.string()).min(2).max(8),
  whyUs: z.string(),
  nextStep: z.string(),
});

export type Proposal = z.infer<typeof proposalSchema>;

/** Кто написал текст КП: модель или шаблон-фолбэк (§8). */
export type AiSource = "model" | "fallback";

/** То, что лежит в estimates.ai_result: текст + источник и язык. */
export type StoredProposal = Proposal & {
  aiSource?: AiSource;
  /** Язык, на котором клиент заполнял калькулятор: на нём же КП. Нет у смет до 2026-12-23. */
  locale?: DocLocale;
};
