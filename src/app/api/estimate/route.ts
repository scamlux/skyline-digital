import { NextResponse } from "next/server";
import { DEFAULT_FX_RATE, quotedPrice } from "@/lib/pricing/quote";
import { getSetting } from "@/lib/portfolio";
import { estimateRequestSchema } from "@/lib/validation/estimate";
import { computePricing } from "@/lib/pricing/engine";
import { generateProposal, fallbackProposal } from "@/lib/ai/client";
import type { StoredProposal } from "@/lib/ai/schema";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { generateToken } from "@/lib/utils";
import { normalizePhone } from "@/lib/phone";
import { createLead, notifyNewLead, typeLabel } from "@/lib/leads";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";

export const runtime = "nodejs";


export async function POST(request: Request) {
  if (!(await rateLimit(`estimate:${clientIp(request)}`))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = estimateRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten() },
      { status: 422 },
    );
  }

  // Captcha before the (paid) AI call and any storage work.
  const captcha = await verifyTurnstile(parsed.data.turnstileToken, clientIp(request));
  if (!captcha.ok) {
    return NextResponse.json({ error: "Captcha failed" }, { status: 403 });
  }

  const { configuration, info, context, locale } = parsed.data;

  // 1. Deterministic price — the single source of truth.
  // Курс фиксируется в смете: смена курса в админке не меняет выданные КП.
  const fxRate = await getSetting<number>("fx_rate", DEFAULT_FX_RATE);
  const pricing = { ...computePricing(configuration), fxRate };
  const price = quotedPrice(pricing);

  const supabase = getSupabaseAdmin();

  // 2. Create the lead first, so it survives even if AI/Telegram fail later.
  let lead;
  try {
    lead = await createLead(supabase, {
      client_name: info.contactName,
      company: info.company,
      email: info.email,
      // В E.164, если номер полный; иначе как ввёл клиент — лид важнее формата.
      phone: normalizePhone(info.phone) || info.phone,
      telegram: info.messenger,
      project_type: configuration.projectType,
      service: typeLabel(configuration.projectType) ?? configuration.projectType,
      description: info.description || info.projectName,
      budget: info.budget,
      deadline: info.deadline,
      calculated_price: price,
      currency: "USD",
      source: context?.source || "calculator",
      utm_source: context?.utm_source,
      utm_medium: context?.utm_medium,
      utm_campaign: context?.utm_campaign,
      utm_content: context?.utm_content,
      landing_page: context?.landing_page,
      referrer: context?.referrer,
    });
  } catch (err) {
    console.error("[estimate] saving lead failed:", err);
    return NextResponse.json({ error: "Could not save lead" }, { status: 500 });
  }

  // 3. Notify Telegram (best-effort).
  await notifyNewLead(supabase, lead);

  // 4. AI proposal (price/timeline overwritten with engine values inside).
  //    On AI failure, fall back to a deterministic template so the estimate is
  //    still issued (spec §8) — the numbers come from the pricing engine either way.
  // aiSource пишется в ai_result — админка показывает, где текст шаблонный.
  let proposal: StoredProposal;
  try {
    const text = await generateProposal({ configuration, info, pricing, locale });
    // Название — слово клиента: модель его не переименовывает.
    proposal = { ...text, projectTitle: info.projectName, aiSource: "model", locale };
  } catch (err) {
    console.error("[estimate] AI proposal generation failed — using template fallback:", String(err));
    proposal = { ...fallbackProposal({ info, locale }), aiSource: "fallback", locale };
  }

  // 5. Enrich lead with the AI summary, then store the estimate.
  try {
    await supabase
      .from("leads")
      .update({ ai_summary: proposal.summary || null })
      .eq("id", lead.id);

    const token = generateToken();
    const { error: estimateError } = await supabase.from("estimates").insert({
      lead_id: lead.id,
      token,
      project_type: configuration.projectType,
      configuration,
      pricing_result: pricing,
      ai_result: proposal,
    });
    if (estimateError) throw estimateError;

    return NextResponse.json(
      { token, pricing, proposal, leadNumber: lead.lead_number },
      { status: 201 },
    );
  } catch (err) {
    console.error("[estimate] persisting estimate failed:", err);
    return NextResponse.json(
      { error: "Could not save estimate", leadNumber: lead.lead_number },
      { status: 500 },
    );
  }
}
