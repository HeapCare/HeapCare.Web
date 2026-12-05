const encounterStatusLabels: Record<string, string> = {
  inprogress: "In progress",
  signed: "Signed",
  closed: "Closed",
  cancelled: "Cancelled"
};

/**
 * Converts server-owned encounter status codes into readable labels.
 * The original status remains untouched for policy checks and CSS state mapping.
 */
export function formatEncounterStatusLabel(status: string | null | undefined): string {
  const value = status?.trim() ?? "";
  const key = value.replace(/[\s_-]/g, "").toLowerCase();
  if (encounterStatusLabels[key]) return encounterStatusLabels[key];

  const readable = value
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return readable ? readable.charAt(0).toUpperCase() + readable.slice(1) : "Not recorded";
}
