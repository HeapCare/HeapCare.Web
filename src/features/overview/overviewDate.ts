function localDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

/**
 * Returns the calendar date observed in the hospital's timezone.
 * Falls back to the browser's local date only when the configured timezone
 * cannot be interpreted by the runtime.
 */
export function getBusinessDate(date: Date, timeZoneId: string): string {
  if (Number.isNaN(date.getTime())) return "";

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timeZoneId,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(date);

    const year = parts.find(part => part.type === "year")?.value;
    const month = parts.find(part => part.type === "month")?.value;
    const day = parts.find(part => part.type === "day")?.value;

    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Keep the Overview usable if a legacy/invalid timezone value is supplied.
  }

  return localDate(date);
}

export function getTodayBusinessDate(timeZoneId: string, now = new Date()): string {
  return getBusinessDate(now, timeZoneId);
}
