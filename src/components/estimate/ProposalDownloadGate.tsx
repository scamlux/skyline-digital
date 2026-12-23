"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { PhoneInputUz } from "@/components/ui/PhoneInputUz";
import { normalizePhone } from "@/lib/phone";

const fieldCls =
  "rounded-full border border-line-night bg-night-deep px-5 py-3 font-mono text-sm text-day outline-none transition-colors placeholder:text-mist/60 focus:border-apricot";

interface Links {
  url: string;
  downloadUrl: string;
}

/**
 * Выдача КП. Телефон спрашиваем, только если его ещё нет в заявке.
 *
 * Файл отдаём обычными ссылками, а не через blob: встроенные браузеры
 * Instagram и Telegram blob-скачивание молча игнорируют. Скачивание
 * запускается само, а ссылки остаются на экране, если браузер его не показал.
 */
export function ProposalDownloadGate({ token, hasPhone = false }: { token: string; hasPhone?: boolean }) {
  const t = useTranslations("estimate.phoneGate");
  const locale = useLocale();
  const [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"phone" | "server" | null>(null);
  const [links, setLinks] = useState<Links | null>(null);
  const phone = normalizePhone(raw);
  const ready = hasPhone || phone !== "";

  const request = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/proposal/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      if (res.status === 400) return setError("phone");
      if (!res.ok) return setError("server");
      // PDF вместо ссылок приходит, только когда хранилище недоступно.
      const isPdf = res.headers.get("content-type")?.includes("application/pdf");
      const blobUrl = isPdf ? URL.createObjectURL(await res.blob()) : "";
      const next: Links = isPdf ? { url: blobUrl, downloadUrl: blobUrl } : await res.json();
      setLinks(next);
      if (!isPdf) window.location.assign(next.downloadUrl);
    } catch {
      setError("server");
    } finally {
      setBusy(false);
    }
  };

  if (links) {
    return (
      <div className="flex flex-wrap items-center gap-4" role="status">
        <span className="text-sm">{t("ready")}</span>
        <a
          href={links.url}
          target="_blank"
          rel="noopener noreferrer"
          className="horizon-gradient rounded-full px-7 py-3.5 text-sm font-medium text-night"
        >
          {t("open")}
        </a>
        <a href={links.downloadUrl} download="KP-Skyline.pdf" className="text-sm underline underline-offset-4">
          {t("save")}
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center">
      {!hasPhone &&
        (locale === "en" ? (
          // Клиенты из-за рубежа: маска +998 не дала бы им ввести номер.
          <input
            type="tel"
            autoComplete="tel"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="+998 90 123 45 67"
            aria-label={t("hint")}
            className={fieldCls}
          />
        ) : (
          <PhoneInputUz value={raw} onChange={setRaw} className={fieldCls} />
        ))}
      <button
        type="button"
        disabled={!ready || busy}
        onClick={request}
        className="horizon-gradient rounded-full px-7 py-3.5 text-sm font-medium text-night transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
        title={!ready ? t("hint") : undefined}
      >
        {busy ? t("loading") : t("download")}
      </button>
      {error && (
        <span className="text-sm text-red-400" role="alert">
          {t(error === "phone" ? "error" : "errorServer")}
        </span>
      )}
    </div>
  );
}
