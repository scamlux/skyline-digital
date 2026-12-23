import { NextResponse } from "next/server";
import { DEFAULT_FX_RATE, quotedPrice } from "@/lib/pricing/quote";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validUntil } from "@/templates/proposal/data";
import { renderProposalPdf } from "@/templates/proposal/render";
import { getSetting } from "@/lib/portfolio";
import { toDocLocale } from "@/lib/locale";
import { normalizePhone } from "@/lib/phone";
import { SITE_URL } from "@/lib/seo";
import {
  sendTelegramDocumentBuffer,
  formatProposalMessage,
  type ProposalForTelegram,
} from "@/lib/telegram";
import { typeLabel } from "@/lib/leads";
import type { StoredProposal } from "@/lib/ai/schema";
import type { PricingResult, ProjectConfiguration } from "@/lib/pricing/types";
import type { LeadRow, ProposalRow } from "@/lib/supabase/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const BUCKET = "proposals";
/** Lifetime of a signed download link. Short: the client is redirected at once. */
const SIGNED_URL_TTL_SECONDS = 60 * 60;

interface SignedLinks {
  /** Открывается в браузере, в том числе внутри Instagram и Telegram. */
  url: string;
  /** Сразу скачивается с нормальным именем файла. */
  downloadUrl: string;
}

/**
 * Две ссылки на файл в закрытом бакете. null — подписать не вышло, тогда
 * вызывающий отдаёт сам PDF.
 */
async function signLinks(
  supabase: SupabaseClient,
  path: string,
  filename: string,
): Promise<SignedLinks | null> {
  const bucket = supabase.storage.from(BUCKET);
  const [view, download] = await Promise.all([
    bucket.createSignedUrl(path, SIGNED_URL_TTL_SECONDS),
    bucket.createSignedUrl(path, SIGNED_URL_TTL_SECONDS, { download: filename }),
  ]);
  if (!view.data?.signedUrl || !download.data?.signedUrl) {
    console.error("[proposal] signing failed:", (view.error ?? download.error)?.message ?? "no url");
    return null;
  }
  return { url: view.data.signedUrl, downloadUrl: download.data.signedUrl };
}

interface EstimateJoined {
  id: string;
  lead_id: string | null;
  ai_result: StoredProposal;
  pricing_result: PricingResult;
  configuration: ProjectConfiguration;
  created_at: string;
  leads: LeadRow | null;
}


/**
 * Скачивание меняет данные (телефон лида, запись КП) и собирает PDF,
 * поэтому только POST: GET-ссылку могли бы дёрнуть превью мессенджеров и боты.
 */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405, headers: { Allow: "POST" } });
}

/** Не больше 10 запросов КП за 10 минут с одного IP. */
const PROPOSAL_RATE = { limit: 10, windowMs: 10 * 60_000 };

async function readPhone(request: Request): Promise<string> {
  try {
    const body = (await request.json()) as { phone?: unknown };
    return typeof body.phone === "string" ? normalizePhone(body.phone) : "";
  } catch {
    return "";
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;

  const typedPhone = await readPhone(request);
  if (!(await rateLimit(`proposal:${clientIp(request)}`, PROPOSAL_RATE))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const supabase = getSupabaseAdmin();

  // Load the estimate + its lead.
  let est: EstimateJoined;
  try {
    const { data, error } = await supabase
      .from("estimates")
      .select(
        "id, lead_id, ai_result, pricing_result, configuration, created_at, leads(*)",
      )
      .eq("token", token)
      .single();
    if (error || !data) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    est = data as unknown as EstimateJoined;
  } catch {
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }

  // Телефон нужен один раз: если он уже есть в заявке, второй раз не спрашиваем.
  if (!typedPhone && !normalizePhone(est.leads?.phone)) {
    return NextResponse.json({ error: "phone_required" }, { status: 400 });
  }
  if (typedPhone && est.lead_id && typedPhone !== est.leads?.phone) {
    await supabase
      .from("leads")
      .update({ phone: typedPhone, updated_at: new Date().toISOString() })
      .eq("id", est.lead_id);
  }

  const lead = est.leads;
  const filename = `KP-Skyline-${lead?.lead_number ?? token.slice(0, 8)}.pdf`;

  // Idempotency: if a proposal PDF already exists for this estimate, serve it
  // through a freshly signed URL (the bucket is private — see migration 0003).
  try {
    const { data: existing } = await supabase
      .from("proposals")
      .select("*")
      .eq("estimate_id", est.id)
      .or("file_path.not.is.null,file_url.not.is.null")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (existing) {
      const row = existing as ProposalRow;
      // Legacy rows (pre-0003) have no file_path; the object still lives at
      // the deterministic `<token>.pdf` path.
      const path = row.file_path ?? `${token}.pdf`;
      const links = await signLinks(supabase, path, filename);
      if (links) return NextResponse.json(links);
      console.warn("[proposal] could not sign existing PDF — regenerating");
    }
  } catch (err) {
    console.error("[proposal] lookup failed (continuing to generate):", err);
  }

  const price = quotedPrice(est.pricing_result);
  // Дата и срок действия — от дня выдачи КП, а не расчёта сметы.
  const issuedAt = new Date();

  // 1. Render the PDF.
  let pdf: Uint8Array;
  try {
    // Курс из сметы; у смет до 2026-12 его нет — берём текущий из настроек.
    const fxRate =
      est.pricing_result.fxRate ?? (await getSetting<number>("fx_rate", DEFAULT_FX_RATE));
    const locale = toDocLocale(est.ai_result.locale);
    pdf = await renderProposalPdf({
      locale,
      configuration: est.configuration,
      pricing: est.pricing_result,
      proposal: est.ai_result,
      isFallback: est.ai_result.aiSource === "fallback",
      number: lead?.lead_number ?? undefined,
      clientName: lead?.client_name ?? undefined,
      company: lead?.company ?? undefined,
      issuedAt,
      fxRate,
      onlineUrl: `${SITE_URL}${locale === "ru" ? "" : `/${locale}`}/estimate/${token}`,
    });
  } catch (err) {
    console.error("[proposal] PDF generation failed:", err);
    return NextResponse.json({ error: "PDF generation failed" }, { status: 500 });
  }

  // 2. Upload to Supabase Storage. If this fails, still return the PDF so the
  //    user gets their КП; a later download will retry storage + Telegram.
  let links: SignedLinks | null = null;
  let filePath: string | null = null;
  try {
    const path = `${token}.pdf`;
    const { error: upErr } = await supabase.storage
      .from(BUCKET)
      .upload(path, Buffer.from(pdf), { contentType: "application/pdf", upsert: true });
    if (upErr) throw upErr;
    filePath = path;
    links = await signLinks(supabase, path, filename);
    console.info("[proposal] PDF stored", path);
  } catch (err) {
    console.error("[proposal] storage upload failed:", err);
    return pdfResponse(pdf, filename);
  }

  // 3. Create the Proposal record (versioned, linked to the lead).
  let proposalRow: ProposalRow | null = null;
  if (lead) {
    try {
      const { data: last } = await supabase
        .from("proposals")
        .select("version")
        .eq("lead_id", lead.id)
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();
      const version = (last?.version ?? 0) + 1;

      const { data: created, error: insErr } = await supabase
        .from("proposals")
        .insert({
          lead_id: lead.id,
          estimate_id: est.id,
          version,
          title: est.ai_result.projectTitle,
          content: est.ai_result,
          total_price: price,
          currency: "USD",
          valid_until: validUntil(issuedAt).toISOString().slice(0, 10),
          file_path: filePath,
          file_url: links?.url ?? null,
          status: "CREATED",
        })
        .select("*")
        .single();
      if (insErr) throw insErr;
      proposalRow = created as ProposalRow;
      console.info("[proposal] created", lead.lead_number, `v${version}`);

      await supabase
        .from("leads")
        .update({ proposal_id: proposalRow.id, status: "PROPOSAL_SENT" })
        .eq("id", lead.id);
    } catch (err) {
      console.error("[proposal] creating proposal record failed:", err);
    }
  }

  // 4. Send the PDF to Telegram (best-effort — never deletes PDF/Proposal).
  if (lead && proposalRow) {
    const payload: ProposalForTelegram = {
      lead_number: lead.lead_number,
      client_name: lead.client_name,
      project_type: typeLabel(lead.project_type),
      service: typeLabel(lead.service ?? lead.project_type),
      total_price: price,
      currency: "USD",
      deadline: lead.deadline,
      package: `${est.configuration.features.length} функц. · ${est.pricing_result.estimatedWeeks} нед.`,
      ai_summary: lead.ai_summary ?? est.ai_result.summary,
      version: proposalRow.version,
      created_at: proposalRow.created_at,
    };
    // The bucket is private, so upload the bytes rather than a signed URL.
    const res = await sendTelegramDocumentBuffer(
      pdf,
      filename,
      formatProposalMessage(payload),
    );
    try {
      if (res.ok) {
        console.info("[telegram] proposal sent", lead.lead_number, res.messageId);
        await supabase
          .from("proposals")
          .update({ status: "SENT", telegram_message_id: res.messageId, telegram_error: null })
          .eq("id", proposalRow.id);
      } else {
        console.error("[telegram] proposal send failed", lead.lead_number, res.error);
        await supabase
          .from("proposals")
          .update({ status: "SEND_FAILED", telegram_error: res.error })
          .eq("id", proposalRow.id);
      }
    } catch (err) {
      console.error("[proposal] failed to persist telegram status:", err);
    }
  }

  // 5. Ссылки на файл; если подписать не вышло — сам PDF.
  return links ? NextResponse.json(links) : pdfResponse(pdf, filename);
}

function pdfResponse(pdf: Uint8Array, filename: string): NextResponse {
  return new NextResponse(Buffer.from(pdf), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
