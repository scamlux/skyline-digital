/** Языки сайта и КП. Неизвестное значение (старые сметы) читаем как русский. */
export const DOC_LOCALES = ["ru", "en", "uz"] as const;
export type DocLocale = (typeof DOC_LOCALES)[number];

export function toDocLocale(value: unknown): DocLocale {
  return DOC_LOCALES.includes(value as DocLocale) ? (value as DocLocale) : "ru";
}
