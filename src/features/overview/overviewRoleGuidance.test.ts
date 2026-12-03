import { describe, expect, it } from "vitest";
import { getOverviewRoleGuidance } from "./overviewRoleGuidance";

describe("getOverviewRoleGuidance", () => {
  it("explains the Patient Registrar's end-to-end front-desk journey", () => {
    expect(getOverviewRoleGuidance("PatientRegistrar")).toContain("find or register patients");
    expect(getOverviewRoleGuidance("PatientRegistrar")).toContain("Only actions allowed");
  });

  it("keeps clinical identity and privilege safeguards explicit", () => {
    const guidance = getOverviewRoleGuidance("ClinicalUser");
    expect(guidance).toContain("permitted encounters");
    expect(guidance).toContain("clinical-privilege checks");
  });

  it("points Hospital Admins toward readiness and daily coordination", () => {
    expect(getOverviewRoleGuidance("HospitalAdmin")).toContain("hospital readiness");
  });

  it("keeps Facility Manager guidance within the assigned hospital", () => {
    expect(getOverviewRoleGuidance("FacilityManager")).toContain("assigned hospital");
  });

  it("describes Facility Viewer access as read-only", () => {
    expect(getOverviewRoleGuidance("FacilityViewer")).toContain("read-only");
  });

  it("keeps platform lifecycle work separate from tenant workspaces", () => {
    expect(getOverviewRoleGuidance("PlatformOperator")).toContain("separate control plane");
  });

  it("uses permission-aware neutral guidance for custom roles", () => {
    expect(getOverviewRoleGuidance("CustomRole")).toContain("active permissions");
    expect(getOverviewRoleGuidance("CustomRole")).toContain("not a count of pending work");
  });
});
