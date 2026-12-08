"use client";

import { useState, useTransition } from "react";
import { setFxRate } from "./actions";

export function FxEditor({ initial }: { initial: number }) {
  const [v, setV] = useState(String(initial));
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <label className="text-xs uppercase tracking-wide text-gray-500">Курс, сум за $1 (для КП)</label>
      <div className="mt-1 flex items-center gap-2">
        <input
          type="number"
          value={v}
          onChange={(e) => { setV(e.target.value); setSaved(false); setError(null); }}
          className="w-36 rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          disabled={pending || !Number(v)}
          onClick={() =>
            start(async () => {
              const res = await setFxRate(Number(v));
              setSaved(res.ok);
              setError(res.ok ? null : (res.error ?? "Не сохранилось"));
            })
          }
          className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {pending ? "…" : saved ? "Сохранено ✓" : "Сохранить"}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
}
