"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { refreshInstagram } from "./actions";

export function RefreshButton({ disabled }: { disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={disabled || pending}
        onClick={() => start(async () => setMsg(await refreshInstagram()))}
        className="inline-flex items-center gap-2 rounded-lg bg-[#1a2238] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-50"
      >
        <RefreshCw size={16} className={pending ? "animate-spin" : ""} aria-hidden />
        {pending ? "Собираю…" : "Обновить сейчас"}
      </button>
      {msg && (
        <p role="status" className={`max-w-sm text-right text-xs ${msg.ok ? "text-emerald-700" : "text-red-700"}`}>
          {msg.message}
        </p>
      )}
    </div>
  );
}
