export type SetupCheckState = "ready" | "review" | "needs-action" | "not-verified";

export interface SetupCheck {
  key: string;
  title: string;
  state: SetupCheckState;
  detail: string;
  href?: string;
}

export interface SetupRecommendation {
  title: string;
  detail: string;
  state: Exclude<SetupCheckState, "ready">;
  statusLabel: string;
  href?: string;
  actionLabel: string;
}

const ROLE_CHECK_PRIORITY: Record<string, readonly string[]> = {
  HospitalAdmin: ["facility", "mrn", "staff", "billing", "team"],
  FacilityManager: ["facility", "staff"]
};

/**
 * Chooses one permission-aware next setup item for the two roles that own
 * hospital setup. A missing read permission is reported as "Not verified",
 * never as a configuration failure. This is guidance only; it does not
 * mutate configuration or infer that an item is production-ready.
 */
export function getOverviewSetupRecommendation(
  primaryRole: string,
  checks: readonly SetupCheck[]
): SetupRecommendation | null {
  const priority = ROLE_CHECK_PRIORITY[primaryRole];
  if (!priority || checks.length === 0) return null;

  const byKey = new Map(checks.map(check => [check.key, check]));
  const ordered = priority
    .map(key => byKey.get(key))
    .filter((check): check is SetupCheck => Boolean(check));

  const selected =
    ordered.find(check => check.state === "needs-action") ??
    ordered.find(check => check.state === "review") ??
    ordered.find(check => check.state === "not-verified");

  if (!selected || selected.state === "ready") return null;

  const statusLabel = selected.state === "needs-action"
    ? "Setup needed"
    : selected.state === "review"
      ? "Review recommended"
      : "Not verified";

  return {
    title: selected.title,
    detail: selected.detail,
    state: selected.state,
    statusLabel,
    href: selected.href,
    actionLabel: selected.href ? `Review ${selected.title}` : "Ask an administrator"
  };
}
