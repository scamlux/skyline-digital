"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/server";

// Курс USD→UZS читает шаблон КП (src/templates/proposal) через settings.fx_rate.
export async function setFxRate(rate: number): Promise<{ ok: boolean }> {
  const db = getSupabaseAdmin();
  const { error } = await db
    .from("settings")
    .upsert({ key: "fx_rate", value: rate, updated_at: new Date().toISOString() }, { onConflict: "key" });
  revalidatePath("/admin/pricing");
  return { ok: !error };
}
