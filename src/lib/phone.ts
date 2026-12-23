/**
 * Телефон в E.164. Узбекский номер можно писать без кода («90 123 45 67»),
 * иностранный — только с «+». Возвращает "" для всего, на что нельзя позвонить.
 */
export function normalizePhone(raw: string | null | undefined): string {
  const s = (raw ?? "").trim();
  const digits = s.replace(/\D/g, "");
  if (digits.length === 9 && !s.startsWith("+")) return `+998${digits}`;
  if (digits.startsWith("998")) return digits.length === 12 ? `+${digits}` : "";
  return s.startsWith("+") && digits.length >= 9 && digits.length <= 15 ? `+${digits}` : "";
}
