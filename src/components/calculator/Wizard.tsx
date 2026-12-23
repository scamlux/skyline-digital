"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { computePricing } from "@/lib/pricing/engine";
import {
  addonKeys,
  featuresByType,
  features as featureDefs,
  addons as addonDefs,
} from "@/lib/pricing/rules";
import { ROLE_LABELS, roleHoursCost } from "@/lib/pricing/roles";
import type { PricingResult, ProjectConfiguration, ProjectType, Urgency } from "@/lib/pricing/types";
import type { Proposal } from "@/lib/ai/schema";
import { cn, formatUsd, roundMoney } from "@/lib/utils";
import { getLeadContext } from "@/lib/leadContext";
import { SunProgress } from "./SunProgress";
import { ProposalDownloadGate } from "@/components/estimate/ProposalDownloadGate";
import { IncludedItems } from "@/components/estimate/IncludedItems";
import { normalizePhone } from "@/lib/phone";
import { formatUzs, quotedPrice } from "@/lib/pricing/quote";
import {
  TurnstileWidget,
  resetTurnstile,
  turnstileEnabled,
} from "@/components/security/TurnstileWidget";

const TYPES: ProjectType[] = [
  "website",
  "webApp",
  "mobileApp",
  "ai",
  "automation",
  "uiux",
  "other",
];

const STEPS = ["type", "features", "addons", "info", "estimate"] as const;

interface InfoState {
  projectName: string;
  description: string;
  deadline: string;
  budget: string;
  contactName: string;
  company: string;
  email: string;
  phone: string;
  messenger: string;
}

const EMPTY_INFO: InfoState = {
  projectName: "",
  description: "",
  deadline: "",
  budget: "",
  contactName: "",
  company: "",
  email: "",
  phone: "",
  messenger: "",
};

interface EstimateResponse {
  token: string;
  pricing: PricingResult;
  proposal: Proposal;
  leadNumber?: string;
}

const inputCls =
  "w-full rounded-lg border border-line-night bg-night-deep px-4 py-3 text-sm text-day outline-none transition-colors placeholder:text-mist/60 focus:border-apricot";

export function Wizard({ initialType }: { initialType?: string } = {}) {
  const t = useTranslations("calc");
  const locale = useLocale();
  const [captchaToken, setCaptchaToken] = useState("");
  const [step, setStep] = useState(0);
  const [projectType, setProjectType] = useState<ProjectType | null>(
    TYPES.includes(initialType as ProjectType) ? (initialType as ProjectType) : null,
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [addons, setAddons] = useState<Set<string>>(new Set());
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [customNote, setCustomNote] = useState("");
  const [info, setInfo] = useState<InfoState>(EMPTY_INFO);
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<EstimateResponse | null>(null);

  // Новый шаг начинается сверху: на телефоне после «Далее» экран иначе остаётся
  // внизу, и начало шага клиент не видит.
  const rootRef = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    rootRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [step]);

  const stepLabels = STEPS.map((s) => t(`steps.${s}`));

  // Live preview: the deterministic engine runs client-side on every change.
  const preview = useMemo(() => {
    if (!projectType) return null;
    return computePricing({
      projectType,
      features: [...selected],
      addons: [...addons],
      urgency,
      customNote,
    });
  }, [projectType, selected, addons, urgency, customNote]);

  function toggle(set: Set<string>, key: string, apply: (s: Set<string>) => void) {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    apply(next);
  }

  function selectType(type: ProjectType) {
    setProjectType(type);
    // Reset features not valid for the new type.
    setSelected(new Set());
  }

  function next() {
    setErrorMsg(null);
    if (step === 0 && !projectType) {
      setErrorMsg(t("errors.selectType"));
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setErrorMsg(null);
    setStep((s) => Math.max(s - 1, 0));
  }

  const infoValid =
    info.projectName.trim() !== "" &&
    info.contactName.trim() !== "" &&
    /.+@.+\..+/.test(info.email);

  async function submit() {
    if (!projectType) return;
    if (!infoValid) {
      setErrorMsg(t("errors.required"));
      return;
    }
    if (turnstileEnabled && !captchaToken) {
      setErrorMsg(t("errors.captcha"));
      return;
    }
    setErrorMsg(null);
    setStatus("sending");
    setStep(4);
    try {
      const res = await fetch("/api/estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          configuration: {
            projectType,
            features: [...selected],
            addons: [...addons],
            urgency,
            customNote,
          },
          info: { ...info, hp: "" },
          locale,
          context: getLeadContext(),
          turnstileToken: captchaToken,
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data: EstimateResponse = await res.json();
      setResult(data);
      setStatus("idle");
    } catch {
      setStatus("error");
      setStep(3);
      setErrorMsg(t("errors.generic"));
      // A token is single-use — issue a fresh one for the retry.
      setCaptchaToken("");
      resetTurnstile();
    }
  }

  const availableFeatures = projectType ? featuresByType[projectType] : [];

  return (
    <div ref={rootRef} className="mx-auto max-w-3xl scroll-mt-28">
      <SunProgress step={step} total={STEPS.length} labels={stepLabels} />

      <p className="mt-6 font-mono text-xs uppercase tracking-wide text-mist">
        {t("stepLabel")} {step + 1} {t("of")} {STEPS.length} — {stepLabels[step]}
      </p>

      <div className="mt-6 min-h-[320px]">
        {/* ——— Step 1: project type ——— */}
        {step === 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => selectType(type)}
                aria-pressed={projectType === type}
                className={cn(
                  "rounded-xl border p-5 text-left transition-colors",
                  projectType === type
                    ? "border-apricot bg-night-deep"
                    : "border-line-night hover:border-mist",
                )}
              >
                <span className="block font-medium text-day">
                  {t(`types.${type}.title`)}
                </span>
                <span className="mt-1 block text-sm text-mist">
                  {t(`types.${type}.desc`)}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* ——— Step 2: features (depend on type) + free-text "Другое" ——— */}
        {step === 1 && (
          <div>
            {availableFeatures.length === 0 ? (
              <p className="text-mist">{t("noFeatures")}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {availableFeatures.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggle(selected, key, setSelected)}
                    aria-pressed={selected.has(key)}
                    className={cn(
                      "flex items-baseline justify-between gap-3 rounded-xl border px-5 py-4 text-left transition-colors",
                      selected.has(key)
                        ? "border-apricot bg-night-deep"
                        : "border-line-night hover:border-mist",
                    )}
                  >
                    <span className="text-sm text-day">{t(`features.${key}`)}</span>
                    <span className="shrink-0 font-mono text-xs text-mist">
                      +{formatUsd(roundMoney(roleHoursCost(featureDefs[key] ?? {})))}
                    </span>
                  </button>
                ))}
              </div>
            )}
            <label className="mt-6 grid gap-1.5">
              <span className="text-sm text-day">{t("custom.label")}</span>
              <textarea
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder={t("custom.placeholder")}
                rows={3}
                maxLength={500}
                className={cn(inputCls, "resize-y")}
              />
              <span className="font-mono text-xs text-mist/70">{t("custom.hint")}</span>
            </label>
          </div>
        )}

        {/* ——— Step 3: addons + urgency ——— */}
        {step === 2 && (
          <div>
            <div className="grid gap-3 sm:grid-cols-2">
              {addonKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggle(addons, key, setAddons)}
                  aria-pressed={addons.has(key)}
                  className={cn(
                    "flex items-baseline justify-between gap-3 rounded-xl border px-5 py-4 text-left transition-colors",
                    addons.has(key)
                      ? "border-apricot bg-night-deep"
                      : "border-line-night hover:border-mist",
                  )}
                >
                  <span className="text-sm text-day">{t(`addons.${key}`)}</span>
                  <span className="shrink-0 font-mono text-xs text-mist">
                    +{formatUsd(roundMoney(roleHoursCost(addonDefs[key] ?? {})))}
                  </span>
                </button>
              ))}
            </div>
            <fieldset className="mt-8">
              <legend className="font-mono text-xs uppercase tracking-wide text-mist">
                {t("urgency.label")}
              </legend>
              <div className="mt-3 flex gap-3">
                {(["normal", "urgent"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUrgency(u)}
                    aria-pressed={urgency === u}
                    className={cn(
                      "rounded-full border px-5 py-2.5 text-sm transition-colors",
                      urgency === u
                        ? "border-apricot text-day"
                        : "border-line-night text-mist hover:border-mist",
                    )}
                  >
                    {t(`urgency.${u}`)}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {/* ——— Step 4: project info ——— */}
        {step === 3 && (
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.projectName")} *</span>
                <input
                  value={info.projectName}
                  onChange={(e) => setInfo({ ...info, projectName: e.target.value })}
                  placeholder={t("info.projectNamePlaceholder")}
                  maxLength={120}
                  className={inputCls}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.deadline")}</span>
                <input
                  value={info.deadline}
                  onChange={(e) => setInfo({ ...info, deadline: e.target.value })}
                  placeholder={t("info.deadlinePlaceholder")}
                  maxLength={120}
                  className={inputCls}
                />
              </label>
            </div>
            <label className="grid gap-1.5">
              <span className="text-sm text-day">{t("info.description")}</span>
              <textarea
                value={info.description}
                onChange={(e) => setInfo({ ...info, description: e.target.value })}
                placeholder={t("info.descriptionPlaceholder")}
                rows={4}
                maxLength={2000}
                className={cn(inputCls, "resize-y")}
              />
            </label>
            {projectType && info.description.trim().length >= 20 && (
              <BriefAssist
                projectType={projectType}
                description={info.description}
                selected={selected}
                addons={addons}
                onAddFeature={(k) => toggle(selected, k, setSelected)}
                onAddAddon={(k) => toggle(addons, k, setAddons)}
                t={t}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.budget")}</span>
                <input
                  value={info.budget}
                  onChange={(e) => setInfo({ ...info, budget: e.target.value })}
                  placeholder={t("info.budgetPlaceholder")}
                  maxLength={120}
                  className={inputCls}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.contactName")} *</span>
                <input
                  value={info.contactName}
                  onChange={(e) => setInfo({ ...info, contactName: e.target.value })}
                  maxLength={120}
                  className={inputCls}
                />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.email")} *</span>
                <input
                  type="email"
                  value={info.email}
                  onChange={(e) => setInfo({ ...info, email: e.target.value })}
                  maxLength={200}
                  className={inputCls}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.phone")}</span>
                <input
                  type="tel"
                  value={info.phone}
                  onChange={(e) => setInfo({ ...info, phone: e.target.value })}
                  placeholder="+998 90 123-45-67"
                  maxLength={60}
                  className={inputCls}
                />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.company")}</span>
                <input
                  value={info.company}
                  onChange={(e) => setInfo({ ...info, company: e.target.value })}
                  maxLength={120}
                  className={inputCls}
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm text-day">{t("info.messenger")}</span>
                <input
                  value={info.messenger}
                  onChange={(e) => setInfo({ ...info, messenger: e.target.value })}
                  placeholder={t("info.messengerPlaceholder")}
                  maxLength={200}
                  className={inputCls}
                />
              </label>
            </div>

            <TurnstileWidget
              onToken={setCaptchaToken}
              language={locale}
              className="mt-1"
            />
          </div>
        )}

        {/* ——— Step 5: estimate ——— */}
        {step === 4 &&
          (result ? (
            <ResultView
              result={result}
              configuration={{ projectType: projectType ?? "other", features: [...selected], addons: [...addons], urgency, customNote }}
              hasPhone={normalizePhone(info.phone) !== ""}
            />
          ) : (
            <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
              <div className="sun-disc h-12 w-12 animate-pulse" aria-hidden />
              <p className="mt-6 text-day">{t("calculating")}</p>
              <p className="mt-2 font-mono text-xs text-mist">{t("calculatingHint")}</p>
            </div>
          ))}
      </div>

      {errorMsg && (
        <p className="mt-4 text-sm text-afterglow" role="alert">
          {errorMsg}
        </p>
      )}

      {/* ——— Footer: nav + live price ——— */}
      {step < 4 && (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-line-night pt-6">
          {preview && (
            <p className="w-full font-mono text-sm text-mist sm:hidden">
              {t("runningTotal")}:{" "}
              <span className="text-day">
                {formatUsd(preview.totalMin)}–{formatUsd(preview.totalMax)}
              </span>{" "}
              · {preview.estimatedWeeks} {t("weeks")}
            </p>
          )}
          <div>
            {step > 0 && (
              <button
                type="button"
                onClick={back}
                className="rounded-full border border-line-night px-6 py-3 text-sm text-mist transition-colors hover:border-mist hover:text-day"
              >
                ← {t("back")}
              </button>
            )}
          </div>
          <div className="flex items-center gap-5">
            {preview && (
              <p className="hidden text-right font-mono text-sm text-mist sm:block">
                {t("runningTotal")}:{" "}
                <span className="text-day">
                  {formatUsd(preview.totalMin)}–{formatUsd(preview.totalMax)}
                </span>{" "}
                · {preview.estimatedWeeks} {t("weeks")}
              </p>
            )}
            {step < 3 ? (
              <button
                type="button"
                onClick={next}
                className="horizon-gradient rounded-full px-7 py-3.5 text-sm font-medium text-night transition-opacity hover:opacity-90"
              >
                {t("next")} →
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                disabled={status === "sending"}
                className="horizon-gradient rounded-full px-7 py-3.5 text-sm font-medium text-night transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {t("submit")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Inline estimate result (Step 5) — mirrors the /estimate/[token] page. */
function ResultView({
  result,
  configuration,
  hasPhone,
}: {
  result: EstimateResponse;
  configuration: ProjectConfiguration;
  hasPhone: boolean;
}) {
  const t = useTranslations("calc.result");
  const { pricing, proposal, token } = result;

  return (
    <div className="text-day">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-apricot">
        {t("eyebrow")}
      </p>
      <h2 className="font-display mt-3 text-2xl font-medium md:text-3xl">
        {proposal.projectTitle}
      </h2>

      <div className="mt-8 grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border border-line-night bg-night-deep p-6">
          <p className="font-mono text-xs uppercase tracking-wide text-mist">
            {t("investment")}
          </p>
          <p className="font-display mt-2 text-2xl md:text-3xl">
            {formatUsd(pricing.totalMin)} – {formatUsd(pricing.totalMax)}
          </p>
          <p className="mt-1 font-mono text-xs text-mist">
            {pricing.fxRate
              ? t("quoteUzs", {
                  price: formatUsd(quotedPrice(pricing)),
                  uzs: formatUzs(quotedPrice(pricing) * pricing.fxRate),
                })
              : t("quote", { price: formatUsd(quotedPrice(pricing)) })}
          </p>
        </div>
        <div className="rounded-xl border border-line-night bg-night-deep p-6">
          <p className="font-mono text-xs uppercase tracking-wide text-mist">
            {t("timeline")}
          </p>
          <p className="font-display mt-2 text-2xl md:text-3xl">
            {t("weeksCount", { n: pricing.estimatedWeeks })}
          </p>
        </div>
      </div>

      {/* КП — сразу под ценой: это то, за чем клиент пришёл. */}
      <div className="mt-6">
        <ProposalDownloadGate token={token} hasPhone={hasPhone} />
      </div>

      <ResultSection title={t("included")}>
        <IncludedItems configuration={configuration} pricing={pricing} />
      </ResultSection>

      <PricingBreakdown pricing={pricing} />

      {proposal.summary && (
        <ResultSection title={t("summary")}>
          <p className="leading-relaxed text-mist">{proposal.summary}</p>
        </ResultSection>
      )}

      {proposal.objectives.length > 0 && (
        <ResultSection title={t("goals")}>
          <ResultList items={proposal.objectives} />
        </ResultSection>
      )}

      <ResultSection title={t("stack")}>
        <div className="flex flex-wrap gap-2">
          {proposal.recommendedStack.map((s) => (
            <span
              key={s}
              className="rounded-full border border-line-night px-3 py-1.5 text-xs text-mist"
            >
              {s}
            </span>
          ))}
        </div>
      </ResultSection>

      <ResultSection title={t("recommendations")}>
        <p className="leading-relaxed text-mist">{proposal.whyUs}</p>
      </ResultSection>

      <ResultSection title={t("nextSteps")}>
        <p className="leading-relaxed text-mist">{proposal.nextStep}</p>
      </ResultSection>

      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Link
          href={`/estimate/${token}`}
          className="font-mono text-sm text-mist underline-offset-4 transition-colors hover:text-day hover:underline"
        >
          {t("permanent")} →
        </Link>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-mist/70">{t("disclaimer")}</p>
    </div>
  );
}

/** Open unit-economics table: role · hours · rate · sum → subtotal → total. */
function PricingBreakdown({ pricing }: { pricing: PricingResult }) {
  const t = useTranslations("calc.result");
  const rows = pricing.roleBreakdown ?? [];
  if (rows.length === 0) return null;

  return (
    <section className="mt-8">
      <h3 className="font-mono text-xs uppercase tracking-wide text-mist">
        {t("breakdown")}
      </h3>
      <div className="mt-3 overflow-x-auto rounded-xl border border-line-night bg-night-deep">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line-night text-left font-mono text-xs uppercase tracking-wide text-mist">
              <th className="px-4 py-3 font-normal">{t("colRole")}</th>
              <th className="px-4 py-3 text-right font-normal">{t("colHours")}</th>
              <th className="px-4 py-3 text-right font-normal">{t("colRate")}</th>
              <th className="px-4 py-3 text-right font-normal">{t("colSum")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.role} className="border-b border-line-night/60">
                <td className="px-4 py-2.5 text-day">{ROLE_LABELS[row.role]}</td>
                <td className="px-4 py-2.5 text-right font-mono text-mist">{row.hours}</td>
                <td className="px-4 py-2.5 text-right font-mono text-mist">
                  {formatUsd(row.rate)}/{t("perHour")}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-day">
                  {formatUsd(row.sum)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-night">
              <td className="px-4 py-2.5 font-mono text-xs uppercase tracking-wide text-mist" colSpan={3}>
                {t("subtotal")}
              </td>
              <td className="px-4 py-2.5 text-right font-mono text-day">
                {formatUsd(pricing.subtotal)}
              </td>
            </tr>
            {pricing.urgencyAmount > 0 && (
              <tr>
                <td className="px-4 py-2.5 font-mono text-xs uppercase tracking-wide text-mist" colSpan={3}>
                  {t("urgencyLine")}
                </td>
                <td className="px-4 py-2.5 text-right font-mono text-day">
                  +{formatUsd(pricing.urgencyAmount)}
                </td>
              </tr>
            )}
            <tr className="border-t border-line-night">
              <td className="px-4 py-3 font-mono text-xs uppercase tracking-wide text-apricot" colSpan={3}>
                {t("total")}
              </td>
              <td className="px-4 py-3 text-right font-display text-lg text-day">
                {formatUsd(pricing.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {pricing.hasCustom && (
        <p className="mt-3 text-sm text-mist">
          <span className="text-apricot">—</span> {t("customLine")}
        </p>
      )}
    </section>
  );
}

function ResultSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h3 className="font-mono text-xs uppercase tracking-wide text-mist">{title}</h3>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function ResultList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2 text-sm leading-relaxed text-mist">
          <span className="text-apricot">—</span>
          {item}
        </li>
      ))}
    </ul>
  );
}

/** Touchpoint A (§8): ИИ-разбор описания — подсказки, вопросы, рекомендации. */
function BriefAssist({
  projectType, description, selected, addons, onAddFeature, onAddAddon, t,
}: {
  projectType: ProjectType;
  description: string;
  selected: Set<string>;
  addons: Set<string>;
  onAddFeature: (k: string) => void;
  onAddAddon: (k: string) => void;
  t: ReturnType<typeof useTranslations>;
}) {
  const [busy, setBusy] = useState(false);
  const [brief, setBrief] = useState<{
    understood_scope: string;
    suggested_option_keys: string[];
    clarifying_questions: string[];
  } | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/estimate/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectType,
          description,
          features: [...selected],
          addons: [...addons],
        }),
      });
      if (res.ok) setBrief((await res.json()) as typeof brief);
    } catch {
      /* без ИИ калькулятор работает как раньше */
    } finally {
      setBusy(false);
    }
  };

  const featureSet = new Set(featuresByType[projectType] ?? []);
  return (
    <div className="mt-4 rounded-xl border border-line-night bg-night-deep p-4">
      {!brief ? (
        <button
          type="button"
          onClick={run}
          disabled={busy}
          className="font-mono text-xs uppercase tracking-wide text-apricot transition-opacity hover:opacity-80 disabled:opacity-50"
        >
          {busy ? t("brief.loading") : t("brief.button")}
        </button>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="text-mist">{brief.understood_scope}</p>
          {brief.suggested_option_keys.length > 0 && (
            <div>
              <p className="font-mono text-xs uppercase tracking-wide text-apricot">{t("brief.suggested")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {brief.suggested_option_keys.map((k) => {
                  const isFeature = featureSet.has(k);
                  const active = isFeature ? selected.has(k) : addons.has(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => (isFeature ? onAddFeature(k) : onAddAddon(k))}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs transition-colors",
                        active ? "border-apricot text-apricot" : "border-line-night text-day hover:border-mist",
                      )}
                    >
                      {active ? "✓ " : "+ "}
                      {isFeature ? t(`features.${k}`) : t(`addons.${k}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {brief.clarifying_questions.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-mist">
              {brief.clarifying_questions.map((q) => <li key={q}>{q}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
