import { beforeEach, describe, expect, it } from "vitest";
import {
  canViewHospitalOverview, mergeDirectoryItems, mergeTenantContextPages, readWorkspaceSelection, resolveDefaultWorkspaceSection, resolveDepartmentSelection, resolveHospitalSelection, resolveTenantSelection,
  hasLegacyTenantScopedPermission, hasTenantScopedPermission, resolveTenantContextPermissions, writeWorkspaceSelection, WORKSPACE_TENANT_SELECTION_KEY,
  workspaceDepartmentSelectionKey, workspaceHospitalSelectionKey
} from "./workspaceSelection";

describe("My work route visibility", () => {
  const noCapabilities = {
    canReadAppointments: false,
    canReadQueue: false,
    canReadDailyCollection: false,
    canReadFacilities: false,
    canReadIdentifierPolicy: false,
    canReadStaff: false,
    canReadBilling: false,
    canManageMemberships: false,
    canReadInpatientRequests: false,
    canReadClinical: false
  };

  it("allows a clinical reader to reach the read-oriented overview without queue.read", () => {
    expect(canViewHospitalOverview({
      ...noCapabilities,
      canReadClinical: true
    })).toBe(true);
  });

  it("does not expose My work when no existing workspace capability is present", () => {
    expect(canViewHospitalOverview(noCapabilities)).toBe(false);
  });
});

describe("workspace context selection", () => {
  beforeEach(() => sessionStorage.clear());

  it("restores only a tenant that exists in the authenticated membership contexts", () => {
    const contexts = [{ tenantId: "tenant-a" }, { tenantId: "tenant-b" }];
    expect(resolveTenantSelection(contexts, "", "tenant-b")).toBe("tenant-b");
    expect(resolveTenantSelection(contexts, "tenant-a", "tenant-b")).toBe("tenant-a");
    expect(resolveTenantSelection(contexts, "", "revoked-tenant")).toBe("");
  });

  it("defaults to the sole available tenant without inventing a context", () => {
    expect(resolveTenantSelection([{ tenantId: "tenant-a" }], "", "")).toBe("tenant-a");
    expect(resolveTenantSelection([], "", "")).toBe("");
  });

  it("restores a hospital only when it is present in the API-filtered hospital list", () => {
    const hospitals = [{ id: "hospital-a" }, { id: "hospital-b" }];
    expect(resolveHospitalSelection(hospitals, "hospital-b")).toBe("hospital-b");
    expect(resolveHospitalSelection(hospitals, "hospital-revoked")).toBe("");
    expect(resolveHospitalSelection([{ id: "hospital-a" }], "")).toBe("hospital-a");
  });

  it("merges later directory pages without duplicates and preserves the first page order", () => {
    const firstPage = [
      { id: "hospital-a", name: "Hospital A" },
      { id: "hospital-b", name: "Hospital B" }
    ];
    const secondPage = [
      { id: "hospital-b", name: "Hospital B (updated)" },
      { id: "hospital-c", name: "Hospital C" }
    ];

    expect(mergeDirectoryItems(firstPage, secondPage)).toEqual([
      { id: "hospital-a", name: "Hospital A" },
      { id: "hospital-b", name: "Hospital B (updated)" },
      { id: "hospital-c", name: "Hospital C" }
    ]);
  });

  it("merges tenant context pages by tenant ID without duplicating memberships", () => {
    const firstPage = [
      { tenantId: "tenant-a", tenantName: "Hospital A" },
      { tenantId: "tenant-b", tenantName: "Hospital B" }
    ];
    const secondPage = [
      { tenantId: "tenant-b", tenantName: "Hospital B updated" },
      { tenantId: "tenant-c", tenantName: "Hospital C" }
    ];

    expect(mergeTenantContextPages(firstPage, secondPage)).toEqual([
      { tenantId: "tenant-a", tenantName: "Hospital A" },
      { tenantId: "tenant-b", tenantName: "Hospital B updated" },
      { tenantId: "tenant-c", tenantName: "Hospital C" }
    ]);
  });

  it("allows audit visibility only when audit.read and Tenant scope belong to one active assignment", () => {
    const now = Date.parse("2026-12-20T12:00:00.000Z");
    const tenantAudit = {
      status: "Active",
      effectiveFromUtc: "2026-12-01T00:00:00.000Z",
      effectiveUntilUtc: null,
      scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }],
      permissions: ["audit.read"]
    };
    const hospitalAudit = {
      ...tenantAudit,
      scopes: [{ scopeType: "Hospital" as const, hospitalId: "hospital-a", departmentId: null }]
    };
    const expiredAudit = {
      ...tenantAudit,
      effectiveUntilUtc: "2026-12-20T12:00:00.000Z"
    };
    const splitAssignments = [
      {
        ...tenantAudit,
        permissions: ["membership.manage"]
      },
      hospitalAudit
    ];

    expect(hasTenantScopedPermission([tenantAudit], "audit.read", now)).toBe(true);
    expect(hasTenantScopedPermission([hospitalAudit], "audit.read", now)).toBe(false);
    expect(hasTenantScopedPermission([expiredAudit], "audit.read", now)).toBe(false);
    expect(hasTenantScopedPermission(splitAssignments, "audit.read", now)).toBe(false);
  });

  it("allows the persisted legacy system role only when its own membership scope is Tenant-wide", () => {
    expect(hasLegacyTenantScopedPermission(["audit.read"], [{ scopeType: "Tenant" }], "audit.read")).toBe(true);
    expect(hasLegacyTenantScopedPermission(["audit.read"], [{ scopeType: "Hospital" }], "audit.read")).toBe(false);
    expect(hasLegacyTenantScopedPermission(["facility.read"], [{ scopeType: "Tenant" }], "audit.read")).toBe(false);
  });

  it("builds a Department preference key isolated by tenant, hospital and OIDC identity", () => {
    const userA = workspaceDepartmentSelectionKey("tenant-a", "hospital-a", "https://id.example.test", "subject-a");
    const userB = workspaceDepartmentSelectionKey("tenant-a", "hospital-a", "https://id.example.test", "subject-b");
    const otherHospital = workspaceDepartmentSelectionKey("tenant-a", "hospital-b", "https://id.example.test", "subject-a");
    const otherTenant = workspaceDepartmentSelectionKey("tenant-b", "hospital-a", "https://id.example.test", "subject-a");
    expect(new Set([userA, userB, otherHospital, otherTenant]).size).toBe(4);
  });

  it("restores only an accessible Department and never chooses arbitrarily in a multi-department hospital", () => {
    const departments = [{ id: "department-a" }, { id: "department-b" }];
    expect(resolveDepartmentSelection(departments, "", "department-b")).toBe("department-b");
    expect(resolveDepartmentSelection(departments, "department-a", "department-b")).toBe("department-a");
    expect(resolveDepartmentSelection(departments, "", "revoked-department")).toBe("");
    expect(resolveDepartmentSelection(departments, "", "")).toBe("");
    expect(resolveDepartmentSelection([{ id: "department-a" }], "", "")).toBe("department-a");
    expect(resolveDepartmentSelection([], "", "department-a")).toBe("");
  });

  it("requires a Tenant scope and permission on the same active effective assignment", () => {
    const now = Date.parse("2026-12-09T12:00:00.000Z");
    const assignments = [
      { status: "Active", effectiveFromUtc: "2026-12-01T00:00:00.000Z", effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }], permissions: ["facility.read"] },
      { status: "Active", effectiveFromUtc: "2026-12-01T00:00:00.000Z", effectiveUntilUtc: null,
        scopes: [{ scopeType: "Hospital" as const, hospitalId: "hospital-a", departmentId: null }], permissions: ["facility.write"] },
      { status: "Active", effectiveFromUtc: "2026-12-01T00:00:00.000Z", effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }], permissions: ["membership.manage"] },
      { status: "Active", effectiveFromUtc: "2026-12-10T00:00:00.000Z", effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }], permissions: ["facility.write"] },
      { status: "Pending", effectiveFromUtc: "2026-12-01T00:00:00.000Z", effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }], permissions: ["facility.write"] }
    ];
    expect(hasTenantScopedPermission(assignments, "facility.read", now)).toBe(true);
    expect(hasTenantScopedPermission(assignments, "facility.write", now)).toBe(false);
    expect(hasTenantScopedPermission(assignments, "membership.manage", now)).toBe(true);
    expect(hasTenantScopedPermission(undefined, "facility.read", now)).toBe(false);
  });
  it("includes assignment permissions only when that assignment covers the selected hospital and department", () => {
    const now = Date.parse("2026-12-01T12:00:00.000Z");
    const assignments = [
      {
        status: "Active",
        effectiveFromUtc: "2026-11-01T00:00:00.000Z",
        effectiveUntilUtc: null,
        scopes: [{ scopeType: "Hospital" as const, hospitalId: "hospital-a", departmentId: null }],
        permissions: ["medication.catalogue.read"]
      },
      {
        status: "Active",
        effectiveFromUtc: "2026-11-01T00:00:00.000Z",
        effectiveUntilUtc: null,
        scopes: [{ scopeType: "Department" as const, hospitalId: "hospital-a", departmentId: "department-a" }],
        permissions: ["prescription.manage", "prescription.sign"]
      }
    ];

    expect(resolveTenantContextPermissions(
      ["encounter.read"], assignments, "hospital-a", "department-a", now
    )).toEqual([
      "encounter.read",
      "medication.catalogue.read",
      "prescription.manage",
      "prescription.sign"
    ]);

    expect(resolveTenantContextPermissions(
      ["encounter.read"], assignments, "hospital-a", "department-b", now
    )).toEqual(["encounter.read", "medication.catalogue.read"]);

    expect(resolveTenantContextPermissions(
      ["encounter.read"], assignments, "hospital-b", "department-a", now
    )).toEqual(["encounter.read"]);
  });

  it("excludes pending, future and expired assignment grants from the visible permission set", () => {
    const now = Date.parse("2026-12-01T12:00:00.000Z");
    const assignments = [
      {
        status: "Pending",
        effectiveFromUtc: "2026-11-01T00:00:00.000Z",
        effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }],
        permissions: ["pending.permission"]
      },
      {
        status: "Active",
        effectiveFromUtc: "2026-12-02T00:00:00.000Z",
        effectiveUntilUtc: null,
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }],
        permissions: ["future.permission"]
      },
      {
        status: "Active",
        effectiveFromUtc: "2026-11-01T00:00:00.000Z",
        effectiveUntilUtc: "2026-12-01T12:00:00.000Z",
        scopes: [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }],
        permissions: ["expired.permission"]
      }
    ];

    expect(resolveTenantContextPermissions(
      ["encounter.read"], assignments, "hospital-a", "department-a", now
    )).toEqual(["encounter.read"]);
  });

  it("chooses the primary task workspace from role and effective scoped permissions", () => {
    const allowed = ["clinical", "admissions", "reception", "overview", "facilities"];

    expect(resolveDefaultWorkspaceSection("PatientRegistrar", allowed, ["patient.register"])).toBe("reception");
    expect(resolveDefaultWorkspaceSection("ClinicalUser", allowed, ["encounter.read"])).toBe("clinical");
    expect(resolveDefaultWorkspaceSection("HospitalAdmin", allowed, ["membership.manage", "patient.register"])).toBe("overview");
    expect(resolveDefaultWorkspaceSection("HospitalAdmin", allowed, ["patient.register", "queue.manage"])).toBe("reception");
    expect(resolveDefaultWorkspaceSection("HospitalAdmin", allowed, ["encounter.read"])).toBe("clinical");
    expect(resolveDefaultWorkspaceSection("FacilityManager", allowed, ["facility.read", "facility.write"])).toBe("facilities");
    expect(resolveDefaultWorkspaceSection(
      "TenantAdmin",
      [...allowed, "memberships"],
      ["membership.manage", "facility.read", "facility.write"]
    )).toBe("overview");
    expect(resolveDefaultWorkspaceSection("FacilityViewer", allowed, ["facility.read"])).toBe("overview");
  });

  it("chooses a task-aware landing workspace for custom roles from effective permissions", () => {
    const allWorkspaces = [
      "clinical",
      "admissions",
      "reception",
      "patient-registration",
      "overview",
      "appointment-management",
      "staff-management",
      "queue",
      "billing",
      "facilities"
    ];

    expect(resolveDefaultWorkspaceSection(
      "CustomRole",
      allWorkspaces,
      ["encounter.read", "inpatient.read", "patient.register"]
    )).toBe("clinical");

    expect(resolveDefaultWorkspaceSection(
      "AdmissionCoordinator",
      allWorkspaces,
      ["inpatient.read", "patient.register"]
    )).toBe("admissions");

    // A registration-only custom role does not have patient lookup/reception
    // access; the landing destination remains the narrower registration task.
    expect(resolveDefaultWorkspaceSection(
      "RegistrationOnly",
      ["overview", "patient-registration"],
      ["patient.register"]
    )).toBe("patient-registration");

    expect(resolveDefaultWorkspaceSection(
      "AppointmentCoordinator",
      ["overview", "appointment-management"],
      ["appointment.read"]
    )).toBe("appointment-management");

    expect(resolveDefaultWorkspaceSection(
      "QueueCoordinator",
      ["overview", "queue"],
      ["queue.manage"]
    )).toBe("queue");

    expect(resolveDefaultWorkspaceSection(
      "BillingOfficer",
      ["overview", "billing"],
      ["billing.invoice.read"]
    )).toBe("billing");

    expect(resolveDefaultWorkspaceSection(
      "StaffCoordinator",
      ["overview", "staff-management"],
      ["staff.manage"]
    )).toBe("staff-management");

    expect(resolveDefaultWorkspaceSection(
      "FacilityCoordinator",
      ["overview", "facilities"],
      ["facility.write"]
    )).toBe("facilities");

    expect(resolveDefaultWorkspaceSection(
      "ReadOnlyFacilityUser",
      ["overview", "facilities"],
      ["facility.read"]
    )).toBe("overview");
  });

  it("prioritizes the platform control plane for platform operators with tenant-scoped permissions", () => {
    const allowed = ["clinical", "admissions", "reception", "overview", "billing", "platform-tenants"];
    expect(resolveDefaultWorkspaceSection(
      "PlatformOperator",
      allowed,
      ["encounter.read", "patient.read", "billing.invoice.read", "platform.tenant.read"]
    )).toBe("platform-tenants");
  });

  it("does not invent platform access when the platform route is not allowed", () => {
    const allowed = ["clinical", "reception", "overview"];
    expect(resolveDefaultWorkspaceSection(
      "PlatformOperator",
      allowed,
      ["encounter.read", "patient.read"]
    )).toBe("clinical");
  });

  it("falls back only to an allowed workspace when a role preference is unavailable", () => {
    expect(resolveDefaultWorkspaceSection("PatientRegistrar", ["overview", "billing"], ["patient.register"])).toBe("overview");
    expect(resolveDefaultWorkspaceSection("ClinicalUser", ["overview"], ["encounter.read"], ["clinical", "overview"])).toBe("overview");
    expect(resolveDefaultWorkspaceSection("CustomRole", ["clinical", "billing"], [], ["billing", "clinical"])).toBe("billing");
    expect(resolveDefaultWorkspaceSection(
      "TenantAdmin", ["overview", "facilities"], ["facility.write"]
    )).toBe("facilities");
    expect(resolveDefaultWorkspaceSection(
      "TenantAdmin", ["facilities"], ["membership.manage", "facility.write"]
    )).toBe("facilities");
    expect(resolveDefaultWorkspaceSection("PatientRegistrar", [])).toBe("");
  });

  it("migrates existing session selections from the old brand keys without losing the selected context", () => {
    const oldTenantKey = "compile" + "care.workspace.tenantId";
    const oldHospitalKey = "compile" + "care.workspace.hospitalId.tenant-a";
    sessionStorage.setItem(oldTenantKey, "tenant-a");
    sessionStorage.setItem(oldHospitalKey, "hospital-a");

    expect(readWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY)).toBe("tenant-a");
    expect(readWorkspaceSelection(workspaceHospitalSelectionKey("tenant-a"))).toBe("hospital-a");
    expect(sessionStorage.getItem(oldTenantKey)).toBeNull();
    expect(sessionStorage.getItem(oldHospitalKey)).toBeNull();
  });

  it("stores tenant and tenant-specific hospital selections in tab-scoped session storage", () => {
    writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, "tenant-a");
    writeWorkspaceSelection(workspaceHospitalSelectionKey("tenant-a"), "hospital-a");
    expect(readWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY)).toBe("tenant-a");
    expect(readWorkspaceSelection(workspaceHospitalSelectionKey("tenant-a"))).toBe("hospital-a");
    writeWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY, "");
    expect(readWorkspaceSelection(WORKSPACE_TENANT_SELECTION_KEY)).toBe("");
  });
});
