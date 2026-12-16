"use server";

import { revalidatePath } from "next/cache";
import { runInstagramPass } from "@/lib/instagram/run";

/** «Обновить сейчас»: the same pass as the cron, without the Telegram digest. */
export async function refreshInstagram(): Promise<{ ok: boolean; message: string }> {
  const r = await runInstagramPass({ telegram: false });
  revalidatePath("/admin/instagram");
  if ("error" in r) return { ok: false, message: `Не настроено: ${r.missing.join(", ")}` };
  if (!r.collect.ok) return { ok: false, message: `Ошибка Instagram API: ${r.collect.error}` };
  const miss = r.collect.missing.length ? ` Не отдано API: ${r.collect.missing.join(", ")}.` : "";
  return {
    ok: true,
    message: `Готово: дней ${r.collect.daysCollected.length}, постов ${r.collect.media}.${miss}`,
  };
}
