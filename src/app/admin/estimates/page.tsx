import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase/server";
import { deleteEstimate } from "./actions";
import { DeleteButton } from "../components/DeleteButton";
import { toEstimateRow, type EstimateRecord } from "./rows";

export const dynamic = "force-dynamic";

export default async function EstimatesPage() {
  if (!isSupabaseConfigured()) return <div className="p-8 text-gray-500">Supabase не настроен.</div>;
  const db = getSupabaseAdmin();
  const { data, count, error } = await db
    .from("estimates")
    .select(
      "id,token,project_type,pricing_result,ai_result,created_at,leads!estimates_lead_id_fkey(lead_number,client_name),proposals!proposals_estimate_id_fkey(version,status,created_at)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = ((data ?? []) as unknown as EstimateRecord[]).map(toEstimateRow);
  const fallbackCount = rows.filter((r) => r.aiLabel === "шаблон").length;

  return (
    <div className="p-8">
      <h1 className="mb-1 text-2xl font-bold text-gray-900">Сметы и КП</h1>
      {error && (
        <p className="mb-4 rounded bg-red-50 p-3 text-sm text-red-700">Не удалось загрузить сметы: {error.message}</p>
      )}
      <p className="mb-6 text-sm text-gray-500">
        Всего смет: {count ?? 0} · последние 100
        {fallbackCount > 0 && (
          <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-amber-700">
            текст по шаблону (ИИ недоступен): {fallbackCount}
          </span>
        )}
      </p>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left text-xs uppercase text-gray-500">
              <th className="p-3">Клиент</th>
              <th className="p-3">Тип</th>
              <th className="p-3">Цена</th>
              <th className="p-3">Текст</th>
              <th className="p-3">КП</th>
              <th className="p-3">Дата</th>
              <th className="p-3">Смета</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-gray-100">
                <td className="p-3 font-medium text-gray-900">{r.client}</td>
                <td className="p-3 text-gray-700">{r.projectType}</td>
                <td className="p-3 text-gray-700">
                  {r.quote != null ? `$${r.quote.toLocaleString("en-US")}` : "—"}
                  <div className="text-xs text-gray-400">{r.range}</div>
                </td>
                <td className={`p-3 ${r.aiLabel === "шаблон" ? "text-amber-700" : "text-gray-500"}`}>{r.aiLabel}</td>
                <td className="p-3 text-gray-500">{r.proposal}</td>
                <td className="p-3 text-gray-500">{r.date}</td>
                <td className="p-3">
                  <a href={`/estimate/${r.token}`} target="_blank" rel="noopener noreferrer" className="text-blue-600">Открыть ↗</a>
                </td>
                <td className="p-3"><DeleteButton onDelete={deleteEstimate.bind(null, r.id)} confirmText="Удалить смету безвозвратно?" /></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="p-10 text-center text-gray-400">Смет пока нет</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
