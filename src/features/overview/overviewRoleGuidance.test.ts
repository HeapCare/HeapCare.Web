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

  it("uses permission-aware neutral guidance for custom roles without a capability profile", () => {
    expect(getOverviewRoleGuidance("CustomRole")).toContain("active permissions");
    expect(getOverviewRoleGuidance("CustomRole")).toContain("not a count of pending work");
  });

  it("explains IPD admission requests and keeps bed placement as a separate authorized step", () => {
    const guidance = getOverviewRoleGuidance("AdmissionCoordinator", { canOpenAdmissions: true });
    expect(guidance).toContain("IPD admissions");
    expect(guidance).toContain("bed placement are separate steps");
    expect(guidance).toContain("authorization rules");
  });

  it("explains a single workspace from a custom role's effective capabilities", () => {
    const guidance = getOverviewRoleGuidance("CustomRole", { canReadClinical: true });
    expect(guidance).toContain("Clinical care");
    expect(guidance).toContain("clinical-privilege checks");
  });

  it("summarizes multiple work areas for a custom role without using the primary role as access", () => {
    const guidance = getOverviewRoleGuidance("CustomRole", {
      canReadPatients: true,
      canPublishAvailability: true,
      canReadQueue: true,
      canReadBilling: true
    });
    expect(guidance).toContain("Patient desk");
    expect(guidance).toContain("appointment coordination");
    expect(guidance).toContain("queue operations");
    expect(guidance).toContain("billing and payments");
    expect(guidance).toContain("available capabilities, not pending-work counts");
    expect(guidance).toContain("server-side authorization");
  });

  it("uses active capabilities rather than the built-in role label when guiding a Patient Registrar", () => {
    const guidance = getOverviewRoleGuidance("PatientRegistrar", { canReadQueue: true });

    expect(guidance).toContain("Use Queue to review arrivals");
    expect(guidance).not.toContain("find or register patients");
    expect(guidance).not.toContain("arrange visits");
  });

  it("does not describe clinical work to a Clinical User without clinical-read capability", () => {
    const guidance = getOverviewRoleGuidance("ClinicalUser", { canReadQueue: true });

    expect(guidance).toContain("Use Queue");
    expect(guidance).not.toContain("Clinical care");
    expect(guidance).not.toContain("clinical-privilege checks");
  });

  it("does not suggest any workspace to a built-in role with no effective capabilities", () => {
    expect(getOverviewRoleGuidance("HospitalAdmin", {})).toContain("No task shortcuts are available");
  });

  it("does not invent workspace tasks when a custom role has no effective capabilities", () => {
    expect(getOverviewRoleGuidance("CustomRole", {})).toContain("No task shortcuts are available");
  });
});
