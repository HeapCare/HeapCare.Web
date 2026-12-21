import { readLocale, type SupportedLocale } from "../i18n/localization";

/**
 * Formats an ISO timestamp in the selected hospital timezone.
 * Falls back to the browser's local timezone only if the configured timezone is invalid.
 */
export function formatDateTimeInTimeZone(
  value: string | null | undefined,
  timeZoneId: string,
  locale: SupportedLocale = readLocale()
): string {
  if (!value) return "Not recorded";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";

  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timeZoneId || "UTC"
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short"
    }).format(date);
  }
}

/**
 * Formats an ISO timestamp's clock time in the selected hospital timezone.
 * Falls back to the browser's local timezone only if the configured timezone is invalid.
 */
export function formatTimeInTimeZone(
  value: string | null | undefined,
  timeZoneId: string,
  locale: SupportedLocale = readLocale()
): string {
  if (!value) return "Time unavailable";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";

  try {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timeZoneId || "UTC"
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  }
}
