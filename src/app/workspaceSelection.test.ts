import { beforeEach, describe, expect, it } from "vitest";
import {
  readWorkspaceSelection, resolveDefaultWorkspaceSection, resolveDepartmentSelection, resolveHospitalSelection, resolveTenantSelection,
  resolveTenantContextPermissions, writeWorkspaceSelection, WORKSPACE_TENANT_SELECTION_KEY,
  workspaceDepartmentSelectionKey, workspaceHospitalSelectionKey
} from "./workspaceSelection";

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
    expect(resolveDefaultWorkspaceSection("FacilityViewer", allowed, ["facility.read"])).toBe("overview");
  });

  it("falls back only to an allowed workspace when a role preference is unavailable", () => {
    expect(resolveDefaultWorkspaceSection("PatientRegistrar", ["overview", "billing"], ["patient.register"])).toBe("overview");
    expect(resolveDefaultWorkspaceSection("ClinicalUser", ["overview"], ["encounter.read"], ["clinical", "overview"])).toBe("overview");
    expect(resolveDefaultWorkspaceSection("CustomRole", ["clinical", "billing"], [], ["billing", "clinical"])).toBe("billing");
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
