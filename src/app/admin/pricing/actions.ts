"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/server";

// Курс USD→UZS читает шаблон КП (src/templates/proposal) через settings.fx_rate.
/** Разумные границы курса сум за $1 — защита от опечатки (0, лишний ноль). */
const FX_MIN = 1_000;
const FX_MAX = 100_000;

export async function setFxRate(rate: number): Promise<{ ok: boolean; error?: string }> {
  if (!Number.isFinite(rate) || rate < FX_MIN || rate > FX_MAX) {
    return { ok: false, error: `Курс должен быть числом от ${FX_MIN} до ${FX_MAX}` };
  }
  const db = getSupabaseAdmin();
  const { error } = await db
    .from("settings")
    .upsert({ key: "fx_rate", value: rate, updated_at: new Date().toISOString() }, { onConflict: "key" });
  revalidatePath("/admin/pricing");
  return { ok: !error };
}
