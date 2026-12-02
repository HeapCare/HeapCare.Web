import { describe, expect, it } from "vitest";
import {
  getOverviewSetupRecommendation,
  type SetupCheck
} from "./overviewSetupRecommendation";

const ready = (key: string, title: string): SetupCheck => ({
  key, title, state: "ready", detail: "Verified."
});

describe("getOverviewSetupRecommendation", () => {
  it("prioritizes required setup work before review items for HospitalAdmin", () => {
    const checks: SetupCheck[] = [
      { key: "facility", title: "Hospital structure", state: "review", detail: "Review departments.", href: "#facilities" },
      ready("mrn", "Patient identifier policy"),
      { key: "staff", title: "Staff assignments", state: "needs-action", detail: "No assignments are visible.", href: "#staff-management" },
      { key: "billing", title: "Billing catalogue", state: "needs-action", detail: "No billing items are visible.", href: "#billing" }
    ];

    expect(getOverviewSetupRecommendation("HospitalAdmin", checks)).toEqual({
      title: "Staff assignments",
      detail: "No assignments are visible.",
      state: "needs-action",
      statusLabel: "Setup needed",
      href: "#staff-management",
      actionLabel: "Review Staff assignments"
    });
  });

  it("uses the role-specific priority when more than one check needs review", () => {
    const checks: SetupCheck[] = [
      { key: "team", title: "Team access", state: "needs-action", detail: "Review access.", href: "#memberships" },
      { key: "staff", title: "Staff assignments", state: "review", detail: "Review assignments.", href: "#staff-management" },
      { key: "facility", title: "Hospital structure", state: "review", detail: "Review departments.", href: "#facilities" }
    ];

    expect(getOverviewSetupRecommendation("FacilityManager", checks)?.title).toBe("Hospital structure");
  });

  it("does not recommend billing or team administration to a FacilityManager", () => {
    const checks: SetupCheck[] = [
      { key: "team", title: "Team access", state: "needs-action", detail: "Not visible.", href: "#memberships" },
      { key: "billing", title: "Billing catalogue", state: "needs-action", detail: "Not visible.", href: "#billing" }
    ];

    expect(getOverviewSetupRecommendation("FacilityManager", checks)).toBeNull();
  });

  it("explains an unverified check without inventing a navigation link", () => {
    const recommendation = getOverviewSetupRecommendation("HospitalAdmin", [
      { key: "facility", title: "Hospital structure", state: "not-verified", detail: "Facility access is not assigned." }
    ]);

    expect(recommendation).toEqual({
      title: "Hospital structure",
      detail: "Facility access is not assigned.",
      state: "not-verified",
      statusLabel: "Not verified",
      actionLabel: "Ask an administrator"
    });
    expect(recommendation?.href).toBeUndefined();
  });

  it("returns no next step when all in-scope setup checks are ready", () => {
    expect(getOverviewSetupRecommendation("HospitalAdmin", [
      ready("facility", "Hospital structure"),
      ready("mrn", "Patient identifier policy"),
      ready("staff", "Staff assignments"),
      ready("billing", "Billing catalogue"),
      ready("team", "Team access")
    ])).toBeNull();
  });

  it("does not show an administrator setup recommendation to operational roles", () => {
    expect(getOverviewSetupRecommendation("PatientRegistrar", [
      { key: "facility", title: "Hospital structure", state: "needs-action", detail: "Not configured." }
    ])).toBeNull();
  });
});
