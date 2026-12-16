import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import { buildReport, reportText } from "@/lib/instagram/report";
import { igGoal, loadIgData } from "@/lib/instagram/store";

// Read-only report for the daily review by Claude (scheduled task) or any
// other script: GET /api/instagram/report?period=day|week|month[&format=text]
// with `Authorization: Bearer <IG_REPORT_TOKEN>`. Closed when the token is unset.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Query = z.object({
  period: z.enum(["day", "week", "month"]).default("week"),
  format: z.enum(["json", "text"]).default("json"),
});

export async function GET(req: Request): Promise<Response> {
  const token = process.env.IG_REPORT_TOKEN;
  if (!token || token.length < 24 || req.headers.get("authorization") !== `Bearer ${token}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const q = Query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return NextResponse.json({ error: "bad query" }, { status: 400 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "supabase not configured" }, { status: 503 });

  const now = Date.now();
  const { days, media } = await loadIgData(getSupabaseAdmin(), now);
  const report = buildReport(days, media, q.data.period, { now, goal: igGoal() });
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (q.data.format === "text") return new Response(reportText(report), { headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" } });
  return NextResponse.json(report, { headers });
}
