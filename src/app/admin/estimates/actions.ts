"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function deleteEstimate(id: string): Promise<{ ok: boolean }> {
  const db = getSupabaseAdmin();
  const { error } = await db.from("estimates").delete().eq("id", id);
  revalidatePath("/admin/estimates");
  revalidatePath("/admin");
  return { ok: !error };
}
