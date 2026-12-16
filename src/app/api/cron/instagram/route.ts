import { NextResponse } from "next/server";
import { runInstagramPass } from "@/lib/instagram/run";

// Daily Instagram collection (vercel.json cron, 01:00 UTC = 06:00 Tashkent).
// Read-only towards Instagram. Closed without CRON_SECRET: Vercel Cron sends
// it as `Authorization: Bearer <CRON_SECRET>`.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const r = await runInstagramPass({ telegram: true });
  return NextResponse.json(r, { status: "error" in r ? 503 : r.ok ? 200 : 502 });
}
