import type { Proposal } from "@/lib/ai/schema";
import { CONTACTS, telegramHandle } from "@/lib/contact";
import type { DocLocale } from "@/lib/locale";
import { priceItems } from "@/lib/pricing/items";
import { DEFAULT_FX_RATE } from "@/lib/pricing/quote";
import type { PricingResult, ProjectConfiguration } from "@/lib/pricing/types";
import en from "../../../messages/en.json";
import ru from "../../../messages/ru.json";
import uz from "../../../messages/uz.json";
import { PROPOSAL_COPY, type ProposalCopy } from "./copy";
import { AFTER_LAUNCH, VALID_DAYS, priceFigures, stageWeeks } from "./numbers";

/**
 * Содержание КП как данные, без вёрстки. Документ собирается полностью из
 * заказа и движка цен; ИИ добавляет только блок «Задача». Нет ИИ — нет блока,
 * всё остальное на месте. Состав и обещания берутся из того, что клиент
 * выбрал: не заказал админ-панель — она в «не входит», а не в тексте.
 */
export interface ProposalInput {
  locale: DocLocale;
  configuration: ProjectConfiguration;
  pricing: PricingResult;
  proposal: Partial<Pick<Proposal, "projectTitle" | "summary" | "objectives">>;
  /** true — текст писал шаблон, а не модель: блок «Задача» не показываем. */
  isFallback?: boolean;
  number?: string;
  clientName?: string;
  company?: string;
  issuedAt: Date;
  fxRate?: number;
  onlineUrl?: string;
}

type Catalog = { calc: { features: Record<string, string>; addons: Record<string, string> } };
const CATALOG: Record<DocLocale, Catalog> = { ru, en, uz };

/** Символы, которые есть в шрифте КП. Остальное (эмодзи, иероглифы) дало бы пустые квадраты. */
const PRINTABLE = /[\u0020-\u007E\u00A0-\u00AC\u00AE-\u00FF\u0401-\u040C\u040E-\u044F\u0451-\u045C\u045E\u045F\u0490-\u0493\u049A\u049B\u04B2\u04B3\u02BC\u2010-\u2014\u2018-\u201A\u201C-\u201E\u2022\u2026\u20BD\u2116]/;

/** Готовит любой текст (в том числе введённый клиентом) к печати. */
export function printable(text: string | null | undefined): string {
  return Array.from((text ?? "").normalize("NFC").replace(/ʻ/g, "‘"))
    .map((ch) => {
      if (/\s/.test(ch)) return ch === "\u00A0" ? ch : " ";
      if (PRINTABLE.test(ch)) return ch;
      const plain = ch.normalize("NFD").replace(/\p{M}/gu, "");
      return PRINTABLE.test(plain) ? plain : "";
    })
    .join("")
    .replace(/ {2,}/g, " ")
    .trim();
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const grouped = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");

/** ДД.ММ.ГГГГ по ташкентскому времени: сервер работает в UTC. */
const day = (d: Date) => {
  const [y, m, dd] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(d).split("-");
  return `${dd}.${m}.${y}`;
};

export function validUntil(issuedAt: Date): Date {
  return new Date(issuedAt.getTime() + VALID_DAYS * 24 * 60 * 60_000);
}

function excluded(cfg: ProjectConfiguration, c: ProposalCopy): string[] {
  const has = (...keys: string[]) => keys.some((k) => cfg.features.includes(k) || cfg.addons.includes(k));
  const isWeb = cfg.projectType === "website" || cfg.projectType === "webApp";
  return [
    c.exContent,
    ...(isWeb && !has("adminPanel") ? [c.exAdmin] : []),
    ...(isWeb && !has("multilingual") ? [c.exLanguages] : []),
    ...(isWeb ? [has("seo") ? c.exAds : c.exAdsAndSeo] : []),
    ...(has("payment", "payments", "paymeClickUzum") ? [c.exPaymentFees] : []),
    ...(cfg.projectType === "mobileApp" ? [c.exStores] : []),
    ...(cfg.projectType === "ai" ? [c.exAiUsage] : []),
  ];
}

function needs(cfg: ProjectConfiguration, c: ProposalCopy): string[] {
  const has = (...keys: string[]) => keys.some((k) => cfg.features.includes(k));
  const isWeb = cfg.projectType === "website" || cfg.projectType === "webApp";
  return [
    c.needPerson,
    ...(isWeb ? [c.needDomain] : []),
    c.needBrand,
    ...(isWeb || cfg.projectType === "mobileApp" ? [c.needContent] : []),
    ...(has("ecommerce") ? [c.needCatalog] : []),
    ...(has("payment", "payments", "paymeClickUzum") ? [c.needMerchant] : []),
    ...(has("integration1c", "crmIntegration", "apiIntegration") ? [c.needIntegration] : []),
    ...(has("rag", "knowledgeBase") ? [c.needDocs] : []),
  ];
}

export function buildProposal(input: ProposalInput) {
  const { locale, configuration, pricing } = input;
  const cfg: ProjectConfiguration = {
    ...configuration,
    features: configuration.features ?? [],
    addons: configuration.addons ?? [],
  };
  const c = PROPOSAL_COPY[locale];
  const catalog = CATALOG[locale].calc;
  const fx = input.fxRate && input.fxRate > 0 ? input.fxRate : DEFAULT_FX_RATE;
  const f = priceFigures(pricing, fx);
  const money = (n: number) => ({ usd: usd(n), uzs: `${grouped(n * fx)} ${c.sum}` });
  const base = c.base[cfg.projectType] ?? c.base.other;

  const items = priceItems(cfg, pricing).map((i) => ({
    title:
      i.kind === "base" ? base.title
      : i.kind === "urgency" ? c.urgent
      : (i.kind === "feature" ? catalog.features : catalog.addons)[i.key] ?? i.key,
    text: i.kind === "base" ? base.text : "",
    price: i.usd === null ? "" : usd(i.usd),
  }));
  const note = printable(cfg.customNote);
  if (note) items.push({ title: c.custom(note), text: "", price: c.customPrice });

  const names = cfg.projectType === "uiux" ? c.stageNamesDesign : c.stageNames;
  const person = printable(input.clientName);
  const company = printable(input.company);

  return {
    copy: c,
    project: printable(input.proposal.projectTitle) || base.title,
    number: printable(input.number),
    client: [person, company].filter(Boolean).join(", "),
    date: day(input.issuedAt),
    validUntil: day(validUntil(input.issuedAt)),
    price: money(f.quote),
    term: c.weeks(pricing.estimatedWeeks),
    task: input.isFallback
      ? null
      : {
          summary: printable(input.proposal.summary),
          goals: (input.proposal.objectives ?? []).map(printable).filter(Boolean).slice(0, 4),
        },
    items,
    excluded: excluded(cfg, c),
    stages: stageWeeks(pricing.estimatedWeeks).map((w, i) => ({
      name: names[i],
      weeks: w.start === w.end ? `${w.start}` : `${w.start}–${w.end}`,
    })),
    prepay: money(f.prepay),
    postpay: money(f.postpay),
    notes: [
      c.payNote(grouped(fx)),
      // У чистого дизайна нечего размещать на хостинге.
      ...(cfg.projectType === "uiux"
        ? []
        : [c.firstYear(usd(AFTER_LAUNCH.yearlyFromSecondYearUsd)), c.editsFrom(usd(AFTER_LAUNCH.editFromUsd))]),
      ...(f.showSaving ? [c.market(usd(f.marketUsd), f.savingPct)] : []),
    ],
    needs: needs(cfg, c),
    onlineUrl: input.onlineUrl,
    contacts: { phone: CONTACTS.phoneDisplay, email: CONTACTS.email, telegram: telegramHandle },
  };
}

export type ProposalData = ReturnType<typeof buildProposal>;
