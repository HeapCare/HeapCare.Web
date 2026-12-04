import { describe, expect, it } from "vitest";
import { getOverviewStartActions } from "./overviewStartActions";
import type { OverviewWorkspaceCapabilities } from "./overviewStartActions";

const allCapabilities: OverviewWorkspaceCapabilities = {
  canReadPatients: true,
  canRegisterPatients: true,
  canReadAppointments: true,
  canPublishAvailability: true,
  canReadQueue: true,
  canReadClinical: true,
  canOpenAdmissions: true,
  canReadBilling: true,
  canReadFacilities: true,
  canReadStaff: true,
  canManageMemberships: true
};

describe("getOverviewStartActions", () => {
  it("prioritizes patient workflow actions for a Patient Registrar", () => {
    expect(getOverviewStartActions("PatientRegistrar", allCapabilities).map(action => action.id))
      .toEqual(["patient-search", "patient-registration", "appointments", "queue"]);
  });

  it("prioritizes clinical work for a Clinical User", () => {
    expect(getOverviewStartActions("ClinicalUser", allCapabilities).map(action => action.id))
      .toEqual(["clinical", "ipd-admissions", "queue", "patient-search"]);
  });

  it("prioritizes setup and hospital governance for a Hospital Admin", () => {
    expect(getOverviewStartActions("HospitalAdmin", allCapabilities).map(action => action.id))
      .toEqual(["setup", "facilities", "staff", "memberships"]);
  });

  it("keeps additional scoped capabilities visible after the primary role's preferred work", () => {
    const actions = getOverviewStartActions("ClinicalUser", {
      ...allCapabilities,
      canReadPatients: false,
      canRegisterPatients: false,
      canReadAppointments: false,
      canPublishAvailability: false,
      canReadQueue: false,
      canOpenAdmissions: false,
      canReadFacilities: false,
      canReadStaff: false,
      canManageMemberships: false
    });
    expect(actions.map(action => action.id)).toEqual(["clinical", "billing"]);
  });

  it("does not suggest tenant-scoped workspaces to a PlatformOperator", () => {
    expect(getOverviewStartActions("PlatformOperator", allCapabilities)).toEqual([]);
  });

  it("does not expose the setup checklist from a role label when no setup capability is assigned", () => {
    const actions = getOverviewStartActions("HospitalAdmin", {
      ...allCapabilities,
      canReadPatients: false,
      canRegisterPatients: false,
      canReadAppointments: false,
      canPublishAvailability: false,
      canReadQueue: false,
      canReadClinical: false,
      canOpenAdmissions: false,
      canReadBilling: false,
      canReadFacilities: false,
      canReadStaff: false,
      canManageMemberships: false
    });
    expect(actions).toEqual([]);
  });

  it("offers the setup checklist to a custom role with scoped setup capabilities", () => {
    const actions = getOverviewStartActions("CustomRole", {
      ...allCapabilities,
      canReadPatients: false,
      canRegisterPatients: false,
      canReadAppointments: false,
      canPublishAvailability: false,
      canReadQueue: false,
      canReadClinical: false,
      canOpenAdmissions: false,
      canReadBilling: false
    });
    expect(actions.map(action => action.id)).toEqual(["facilities", "staff", "memberships", "setup"]);
  });

  it("does not expose the setup checklist to a clinical-only assignment", () => {
    const actions = getOverviewStartActions("ClinicalUser", {
      ...allCapabilities,
      canReadPatients: false,
      canRegisterPatients: false,
      canReadAppointments: false,
      canPublishAvailability: false,
      canReadQueue: false,
      canReadClinical: true,
      canOpenAdmissions: false,
      canReadBilling: false,
      canReadFacilities: false,
      canReadStaff: false,
      canManageMemberships: false
    });
    expect(actions.map(action => action.id)).toEqual(["clinical"]);
  });

  it("prioritizes clinical and IPD admission tasks before generic operations for a custom role", () => {
    expect(getOverviewStartActions("AdmissionAndClinicalCoordinator", allCapabilities).map(action => action.id))
      .toEqual(["clinical", "ipd-admissions", "patient-search", "patient-registration"]);
  });

  it("offers IPD admissions only when the current permission set opens the admissions workspace", () => {
    const admissionOnly: OverviewWorkspaceCapabilities = {
      ...allCapabilities,
      canReadPatients: false,
      canRegisterPatients: false,
      canReadAppointments: false,
      canPublishAvailability: false,
      canReadQueue: false,
      canReadClinical: false,
      canOpenAdmissions: true,
      canReadBilling: false,
      canReadFacilities: false,
      canReadStaff: false,
      canManageMemberships: false
    };
    expect(getOverviewStartActions("AdmissionCoordinator", admissionOnly).map(action => action.id))
      .toEqual(["ipd-admissions"]);
    expect(getOverviewStartActions("AdmissionCoordinator", {
      ...admissionOnly,
      canOpenAdmissions: false
    })).toEqual([]);
  });

  it("caps the number of actions and handles an unknown role safely", () => {
    expect(getOverviewStartActions("CustomRole", allCapabilities, 2).map(action => action.id))
      .toEqual(["clinical", "ipd-admissions"]);
    expect(getOverviewStartActions("CustomRole", allCapabilities, 0)).toEqual([]);
  });

  it("uses in-app anchors only for the corresponding existing workspaces", () => {
    const paths = getOverviewStartActions("PatientRegistrar", allCapabilities).map(action => action.href);
    expect(paths).toEqual(["#reception", "#patient-registration", "#appointment-management", "#queue"]);
  });
});
