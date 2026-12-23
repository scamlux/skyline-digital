import type { DocLocale } from "@/lib/locale";
import type { ProjectConfiguration } from "@/lib/pricing/types";
import type { ProjectInfo } from "@/lib/validation/estimate";
import ruMessages from "../../../messages/ru.json";

const FEATURE_LABELS: Record<string, string> = (
  ruMessages as { calc: { features: Record<string, string>; addons: Record<string, string> } }
).calc.features;
const ADDON_LABELS: Record<string, string> = (
  ruMessages as { calc: { features: Record<string, string>; addons: Record<string, string> } }
).calc.addons;

const TYPE_LABELS: Record<string, string> = {
  website: "Сайт",
  webApp: "Веб-приложение",
  mobileApp: "Мобильное приложение",
  ai: "AI-решение",
  automation: "Автоматизация",
  uiux: "UI/UX-дизайн",
  other: "Проект",
};

const LANGUAGE: Record<DocLocale, string> = {
  ru: "русский",
  en: "английский",
  uz: "узбекский (латиница)",
};

/** Системный промпт: модель описывает задачу клиента, остальное в КП собирает код. */
export const SYSTEM_PROMPT = `Ты готовишь текст для коммерческого предложения Skyline Digital (Ташкент).
Его читает заказчик. Пиши коротко, просто и по делу, опираясь на его бриф.

ПРАВИЛА:
1. Никаких цен, сумм, процентов и сроков: их подставляет система.
2. Не добавляй функций, интеграций и услуг, которых нет в брифе. Список работ
   клиент увидит отдельно.
3. Не обещай гарантий и результатов в продажах.
4. Если бриф короткий, пиши короче. Не додумывай факты о клиенте.
5. Без рекламных слов («уникальный», «инновационный», «под ключ») и общих фраз,
   которые подойдут любому.
6. Пиши на языке из поля language.

ПОЛЯ:
— projectTitle: название проекта, как его написал клиент.
— summary: 1–3 предложения, что нужно клиенту и зачем.
— objectives: 2–4 цели проекта, каждая до десяти слов.
— recommendedStack: технологии, нужные под этот объём.
— whyUs: 1–2 предложения, как мы подойдём именно к этой задаче.
— nextStep: один конкретный следующий шаг.`;

export function buildUserPrompt(input: {
  configuration: ProjectConfiguration;
  info: ProjectInfo;
  locale: DocLocale;
}): string {
  const { configuration, info, locale } = input;
  const featureLabels = (configuration.features ?? []).map((k) => FEATURE_LABELS[k] ?? k);
  const addonLabels = (configuration.addons ?? []).map((k) => ADDON_LABELS[k] ?? k);
  return JSON.stringify(
    {
      language: LANGUAGE[locale],
      client: {
        projectName: info.projectName,
        description: info.description,
        company: info.company || undefined,
        desiredDeadline: info.deadline || undefined,
      },
      project: {
        type: TYPE_LABELS[configuration.projectType] ?? configuration.projectType,
        selectedFeatures: featureLabels,
        selectedAddons: addonLabels,
        urgent: configuration.urgency === "urgent",
        customNote: configuration.customNote || undefined,
      },
    },
    null,
    2,
  );
}
