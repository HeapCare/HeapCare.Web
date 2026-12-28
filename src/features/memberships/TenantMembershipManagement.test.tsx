import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTenantMembership,
  createTenantRoleAssignment,
  deactivateTenantMembership,
  expireTenantRoleAssignment,
  listDepartments,
  listTenantInvitations,
  createTenantInvitation,
  resendTenantInvitation,
  revokeTenantInvitation,
  expireTenantInvitation,
  listTenantMemberships,
  listTenantRoleAssignments,
  listTenantRoleAssignmentHistory,
  listTenantRoles,
  reactivateTenantMembership,
  revokeTenantRoleAssignment,
  updateTenantMembership,
  updateTenantRoleAssignmentScopes
} from "../../api/heapcare";
import type { Hospital, TenantInvitation, TenantMembership, TenantRoleAssignment } from "../../api/heapcare";
import { getAssignmentScopeValidationError, getRoleAssignmentScopeValidationError, isValidRoleAssignmentScopes, TenantMembershipManagement } from "./TenantMembershipManagement";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) {
      super("Membership request failed.");
    }
  },
  createTenantMembership: vi.fn(),
  createTenantRoleAssignment: vi.fn(),
  deactivateTenantMembership: vi.fn(),
  expireTenantRoleAssignment: vi.fn(),
  listDepartments: vi.fn(),
  listTenantInvitations: vi.fn(),
  createTenantInvitation: vi.fn(),
  resendTenantInvitation: vi.fn(),
  revokeTenantInvitation: vi.fn(),
  expireTenantInvitation: vi.fn(),
  listTenantMemberships: vi.fn(),
  listTenantRoleAssignments: vi.fn(),
  listTenantRoleAssignmentHistory: vi.fn(),
  listTenantRoles: vi.fn(),
  reactivateTenantMembership: vi.fn(),
  revokeTenantRoleAssignment: vi.fn(),
  updateTenantMembership: vi.fn(),
  updateTenantRoleAssignmentScopes: vi.fn()
}));

const hospital: Hospital = { id: "hospital-1", name: "City Hospital", code: "CITY" };
const tenantScope = [{ scopeType: "Tenant" as const, hospitalId: null, departmentId: null }];
const hospitalScope = [{ scopeType: "Hospital" as const, hospitalId: hospital.id, departmentId: null }];
const membership: TenantMembership = {
  id: "membership-1",
  issuer: "https://identity.example.test",
  subject: "another-user-subject",
  userIdentityId: "identity-1",
  role: "FacilityViewer",
  isActive: true,
  createdAtUtc: "2026-11-26T00:00:00Z",
  updatedAtUtc: "2026-11-26T00:00:00Z",
  scopes: hospitalScope
};
const availableRoles = [
  { id: "role-admin", code: "HospitalAdmin", name: "Hospital Administrator", description: "Tenant administrator", isSystem: true, isActive: true, permissionCodes: ["membership.manage"], createdAtUtc: "", updatedAtUtc: "" },
  { id: "role-viewer", code: "FacilityViewer", name: "Facility Viewer", description: "Read-only facility access", isSystem: true, isActive: true, permissionCodes: ["facility.read"], createdAtUtc: "", updatedAtUtc: "" },
  { id: "role-manager", code: "FacilityManager", name: "Facility Manager", description: "Facility updates", isSystem: true, isActive: true, permissionCodes: ["facility.read", "facility.write"], createdAtUtc: "", updatedAtUtc: "" },
  { id: "role-clinical", code: "ClinicalUser", name: "Clinical User", description: "Clinical workflow", isSystem: true, isActive: true, permissionCodes: ["encounter.read"], createdAtUtc: "", updatedAtUtc: "" }
];
const page = (items: TenantMembership[]) => ({
  items, page: 1, pageSize: 50, totalCount: items.length, totalPages: items.length ? 1 : 0
});
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "test-token",
  tenantId: "tenant-1",
  currentIssuer: "https://identity.example.test",
  currentSubject: "current-admin-subject",
  permissions: ["membership.manage"],
  scopes: tenantScope,
  hospitals: [hospital],
  roleRevision: 0,
  onBusyChange: vi.fn()
};

describe("assignment scope validation", () => {
  it("rejects exact duplicate hospital scopes", () => {
    expect(getAssignmentScopeValidationError([
      { scopeType: "Hospital", hospitalId: hospital.id, departmentId: null },
      { scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }
    ])).toContain("Duplicate organization scopes are not allowed.");
  });

  it("rejects exact duplicate department scopes", () => {
    expect(getAssignmentScopeValidationError([
      { scopeType: "Department", hospitalId: hospital.id, departmentId: "department-1" },
      { scopeType: "Department", hospitalId: hospital.id, departmentId: "department-1" }
    ])).toContain("Duplicate organization scopes are not allowed.");
  });

  it("rejects a department scope already covered by its hospital scope", () => {
    expect(getAssignmentScopeValidationError([
      { scopeType: "Hospital", hospitalId: hospital.id, departmentId: null },
      { scopeType: "Department", hospitalId: hospital.id, departmentId: "department-1" }
    ])).toContain("A department scope is redundant");
  });

  it("allows distinct department and hospital scopes", () => {
    expect(getAssignmentScopeValidationError([
      { scopeType: "Department", hospitalId: hospital.id, departmentId: "department-1" },
      { scopeType: "Department", hospitalId: hospital.id, departmentId: "department-2" },
      { scopeType: "Hospital", hospitalId: "hospital-2", departmentId: null }
    ])).toBeNull();
  });
});

describe("role assignment scope validation", () => {
  const hospitalScope = { scopeType: "Hospital" as const, hospitalId: "hospital-1", departmentId: null };
  const tenantScope = { scopeType: "Tenant" as const, hospitalId: null, departmentId: null };
  const departmentScope = { scopeType: "Department" as const, hospitalId: "hospital-1", departmentId: "department-1" };

  it("requires HospitalAdmin to have exactly one Hospital scope", () => {
    expect(isValidRoleAssignmentScopes("HospitalAdmin", [hospitalScope])).toBe(true);
    expect(getRoleAssignmentScopeValidationError("HospitalAdmin", [tenantScope])).toMatch(/exactly one Hospital/);
    expect(isValidRoleAssignmentScopes("HospitalAdmin", [departmentScope])).toBe(false);
    expect(isValidRoleAssignmentScopes("HospitalAdmin", [
      hospitalScope,
      { ...hospitalScope, hospitalId: "hospital-2" }
    ])).toBe(false);
  });

  it("retains ordinary scope choices for other operational roles", () => {
    expect(isValidRoleAssignmentScopes("FacilityManager", [tenantScope])).toBe(true);
    expect(isValidRoleAssignmentScopes("FacilityManager", [hospitalScope])).toBe(true);
    expect(isValidRoleAssignmentScopes("FacilityManager", [departmentScope])).toBe(true);
  });
});

describe("TenantMembershipManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listTenantInvitations).mockResolvedValue({
      items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0
    });
    vi.mocked(createTenantInvitation).mockResolvedValue({
      id: "invitation-1", invitedEmail: "new.staff@example.test", status: "Pending",
      expiresAtUtc: "2026-12-06T00:00:00Z", createdAtUtc: "2026-11-29T00:00:00Z",
      acceptedAtUtc: null, revokedAtUtc: null, reason: "Invite a facility viewer for onboarding.",
      roleAssignments: [{ roleCode: "FacilityViewer", effectiveFromUtc: "2026-11-29T00:00:00Z",
        effectiveUntilUtc: null, scopes: hospitalScope }],
      localSecret: null, deliveryStatus: "NotConfigured"
    });
    vi.mocked(resendTenantInvitation).mockResolvedValue({
      id: "invitation-1", invitedEmail: "new.staff@example.test", status: "Pending",
      expiresAtUtc: "2026-12-06T00:00:00Z", createdAtUtc: "2026-11-29T00:00:00Z",
      acceptedAtUtc: null, revokedAtUtc: null, reason: "Resent",
      roleAssignments: [{ roleCode: "FacilityViewer", effectiveFromUtc: "2026-11-29T00:00:00Z",
        effectiveUntilUtc: null, scopes: hospitalScope }],
      localSecret: null, deliveryStatus: "NotConfigured"
    });
    vi.mocked(revokeTenantInvitation).mockResolvedValue({
      id: "invitation-1", invitedEmail: "new.staff@example.test", status: "Revoked",
      expiresAtUtc: "2026-12-06T00:00:00Z", createdAtUtc: "2026-11-29T00:00:00Z",
      acceptedAtUtc: null, revokedAtUtc: "2026-11-29T00:00:00Z", reason: "Revoked",
      roleAssignments: [], localSecret: null, deliveryStatus: "NotConfigured"
    });
    vi.mocked(expireTenantInvitation).mockResolvedValue({
      id: "invitation-1", invitedEmail: "new.staff@example.test", status: "Expired",
      expiresAtUtc: "2026-11-28T00:00:00Z", createdAtUtc: "2026-11-20T00:00:00Z",
      acceptedAtUtc: null, revokedAtUtc: null, reason: "Expired",
      roleAssignments: [], localSecret: null, deliveryStatus: "NotConfigured"
    });
    vi.mocked(listTenantMemberships).mockResolvedValue(page([membership]));
    vi.mocked(listTenantRoles).mockResolvedValue(availableRoles);
    vi.mocked(listTenantRoleAssignments).mockResolvedValue([{
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Active",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Initial access"
    }]);
    vi.mocked(listTenantRoleAssignmentHistory).mockResolvedValue({
      items: [{
        id: "history-1",
        action: "ScopesUpdated",
        actorIssuer: "https://identity.example.test",
        actorSubject: "hospital-admin-subject",
        reason: "Moved the user to the Medicine department.",
        previousState: {
          roleCode: "FacilityViewer", status: "Active", effectiveFromUtc: "2026-11-26T00:00:00Z",
          effectiveUntilUtc: null, scopes: hospitalScope
        },
        newState: {
          roleCode: "FacilityViewer", status: "Active", effectiveFromUtc: "2026-11-26T00:00:00Z",
          effectiveUntilUtc: null, scopes: hospitalScope
        },
        changedAtUtc: "2026-11-29T10:00:00Z"
      }],
      page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    vi.mocked(listDepartments).mockResolvedValue({
      items: [{ id: "department-1", hospitalId: hospital.id, name: "Medicine", code: "MED" }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    vi.mocked(createTenantMembership).mockResolvedValue(membership);
    vi.mocked(createTenantRoleAssignment).mockResolvedValue({
      id: "assignment-manager",
      roleId: "role-manager",
      roleCode: "FacilityManager",
      status: "Active",
      effectiveFromUtc: "2026-11-29T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Approved additional facility duties"
    });
    vi.mocked(listTenantRoleAssignments).mockResolvedValue([{
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Active",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Initial access"
    }]);
    vi.mocked(updateTenantRoleAssignmentScopes).mockResolvedValue({
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Active",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Scope change"
    });
    vi.mocked(revokeTenantRoleAssignment).mockResolvedValue({
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Revoked",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: "2026-11-29T00:00:00Z",
      scopes: hospitalScope,
      reason: "No longer required"
    });
    vi.mocked(expireTenantRoleAssignment).mockResolvedValue({
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Expired",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: "2026-11-29T00:00:00Z",
      scopes: hospitalScope,
      reason: "Period ended"
    });
    vi.mocked(updateTenantMembership).mockResolvedValue(membership);
    vi.mocked(deactivateTenantMembership).mockResolvedValue({ ...membership, isActive: false });
    vi.mocked(reactivateTenantMembership).mockResolvedValue(membership);
  });

  it("shows a department-load error in the scope editor and retries that hospital on demand", async () => {
    vi.mocked(listDepartments).mockRejectedValueOnce(new Error("Department directory is temporarily unavailable."));

    render(<TenantMembershipManagement {...props} />);
    fireEvent.change(await screen.findByLabelText("Role 1"), { target: { value: "FacilityViewer" } });
    fireEvent.change(document.getElementById("invitation-role-0-scope-type-0")!, { target: { value: "Department" } });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Departments for City Hospital could not be loaded. Department directory is temporarily unavailable."
    );
    expect(screen.getByLabelText("Department")).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Retry departments for City Hospital" }));
    await waitFor(() => expect(listDepartments).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("option", { name: "Medicine · MED" })).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains when a hospital has no departments to assign", async () => {
    vi.mocked(listDepartments).mockResolvedValueOnce({
      items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0
    });

    render(<TenantMembershipManagement {...props} />);
    fireEvent.change(await screen.findByLabelText("Role 1"), { target: { value: "FacilityViewer" } });
    fireEvent.change(document.getElementById("invitation-role-0-scope-type-0")!, { target: { value: "Department" } });

    expect(await screen.findByText("No departments are available in City Hospital.")).toBeInTheDocument();
    expect(screen.getByLabelText("Department")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Retry departments for City Hospital" })).not.toBeInTheDocument();
  });
  it("loads and adds a separately scoped role assignment without replacing the legacy role", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    expect(await screen.findByText(/Initial access/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Role *"), { target: { value: "FacilityManager" } });
    fireEvent.change(document.getElementById("assignment-create-reason-membership-1")!, {
      target: { value: "Approved additional facility duties" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add role assignment" }));

    await waitFor(() => expect(createTenantRoleAssignment).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      membership.id,
      {
        roleCode: "FacilityManager",
        scopes: [{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }],
        effectiveFromUtc: null,
        effectiveUntilUtc: null,
        reason: "Approved additional facility duties"
      }
    ));
    expect(await screen.findByText("Role assignment created.")).toBeInTheDocument();
  });

  it("limits a delegated HospitalAdmin assignment to exactly one Hospital", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    fireEvent.change(screen.getByLabelText("Role *"), { target: { value: "HospitalAdmin" } });

    expect(await screen.findByText(/HospitalAdmin must be assigned to exactly one Hospital/)).toBeInTheDocument();
    expect(document.getElementById("assignment-create-membership-1-scope-type-0")).toHaveValue("Hospital");
    const roleScopeSection = screen.getByText("Role scope").closest(".membership-scope-section");
    expect(roleScopeSection?.querySelector("button.membership-add-scope")).toBeNull();

    fireEvent.change(document.getElementById("assignment-create-reason-membership-1")!, {
      target: { value: "Approved hospital administrator assignment" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add role assignment" }));

    await waitFor(() => expect(createTenantRoleAssignment).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      membership.id,
      {
        roleCode: "HospitalAdmin",
        scopes: [{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }],
        effectiveFromUtc: null,
        effectiveUntilUtc: null,
        reason: "Approved hospital administrator assignment"
      }
    ));
  });

  it("keeps expanded role assignments mounted while the parent membership list refreshes", async () => {
    let resolveMembershipRefresh!: (result: ReturnType<typeof page>) => void;
    const viewerAssignment: TenantRoleAssignment = {
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Active",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Initial access"
    };
    const managerAssignment: TenantRoleAssignment = {
      id: "assignment-manager",
      roleId: "role-manager",
      roleCode: "FacilityManager",
      status: "Active",
      effectiveFromUtc: "2026-11-29T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Approved additional facility duties"
    };

    vi.mocked(listTenantMemberships)
      .mockReset()
      .mockResolvedValueOnce(page([membership]))
      .mockImplementationOnce(() => new Promise(resolve => { resolveMembershipRefresh = resolve; }));
    vi.mocked(listTenantRoleAssignments)
      .mockReset()
      .mockResolvedValueOnce([viewerAssignment])
      .mockResolvedValueOnce([viewerAssignment, managerAssignment]);

    render(<TenantMembershipManagement {...props} />);
    expect(await screen.findByRole("heading", { name: "People & access" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Manage role assignments" }));
    expect(await screen.findByText("Reason: Initial access")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Role *"), { target: { value: "FacilityManager" } });
    fireEvent.change(document.getElementById("assignment-create-reason-membership-1")!, {
      target: { value: "Approved additional facility duties" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add role assignment" }));

    await waitFor(() => expect(listTenantMemberships).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Refreshing memberships…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide assignments" })).toBeInTheDocument();
    expect(screen.getByText("Reason: Approved additional facility duties")).toBeInTheDocument();

    resolveMembershipRefresh(page([membership]));
    expect(await screen.findByText("Role assignment created.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide assignments" })).toBeInTheDocument();
    expect(screen.getByText("Reason: Approved additional facility duties")).toBeInTheDocument();
  });

  it("does not let an older initial assignment load overwrite a newer post-create refresh", async () => {
    let resolveInitialLoad!: (assignments: TenantRoleAssignment[]) => void;
    const initialAssignment: TenantRoleAssignment = {
      id: "assignment-viewer",
      roleId: "role-viewer",
      roleCode: "FacilityViewer",
      status: "Active",
      effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Initial access"
    };
    const createdAssignment: TenantRoleAssignment = {
      id: "assignment-manager",
      roleId: "role-manager",
      roleCode: "FacilityManager",
      status: "Active",
      effectiveFromUtc: "2026-11-29T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: hospitalScope,
      reason: "Approved additional facility duties"
    };
    vi.mocked(listTenantRoleAssignments)
      .mockReset()
      .mockImplementationOnce(() => new Promise(resolve => { resolveInitialLoad = resolve; }))
      .mockResolvedValueOnce([initialAssignment, createdAssignment]);

    render(<TenantMembershipManagement {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    await waitFor(() => expect(listTenantRoleAssignments).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Role *"), { target: { value: "FacilityManager" } });
    fireEvent.change(document.getElementById("assignment-create-reason-membership-1")!, {
      target: { value: "Approved additional facility duties" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add role assignment" }));

    expect(await screen.findByText("Reason: Approved additional facility duties")).toBeInTheDocument();

    // Simulate a delayed initial GET finishing after the mutation-triggered GET.
    resolveInitialLoad([initialAssignment]);
    await waitFor(() => expect(screen.getByText("Reason: Approved additional facility duties")).toBeInTheDocument());
    expect(screen.getByText(/multiple active assignments/)).toBeInTheDocument();
  });

  it("locks the legacy single-role editor when multiple active assignments exist", async () => {
    vi.mocked(listTenantRoleAssignments).mockResolvedValueOnce([
      {
        id: "assignment-viewer",
        roleId: "role-viewer",
        roleCode: "FacilityViewer",
        status: "Active",
        effectiveFromUtc: "2026-11-26T00:00:00Z",
        effectiveUntilUtc: null,
        scopes: hospitalScope,
        reason: "Initial access"
      },
      {
        id: "assignment-manager",
        roleId: "role-manager",
        roleCode: "FacilityManager",
        status: "Active",
        effectiveFromUtc: "2026-11-29T00:00:00Z",
        effectiveUntilUtc: null,
        scopes: hospitalScope,
        reason: "Additional access"
      }
    ]);
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    await screen.findByText(/Additional access/);
    expect(screen.getByRole("button", { name: "Edit membership access" })).toBeDisabled();
    expect(screen.getByText(/multiple active assignments/)).toBeInTheDocument();
  });

  it("revokes an assignment only after a reason is supplied", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    await screen.findByText(/Initial access/);
    fireEvent.click(screen.getByRole("button", { name: "Revoke role" }));
    fireEvent.change(document.getElementById("assignment-lifecycle-reason-assignment-viewer")!, {
      target: { value: "No longer required" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirm revoke" }));

    await waitFor(() => expect(revokeTenantRoleAssignment).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1",
      membership.id, "assignment-viewer", "No longer required"
    ));
  });

  it("guides administrators through identity invitation, tenant access and optional workforce setup", async () => {
    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByRole("heading", { name: "Add a person to your hospital team" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Start an invitation" })).toHaveAttribute("href", "#tenant-invitation-email");
    expect(screen.getByRole("link", { name: "Review current memberships" })).toHaveAttribute("href", "#tenant-memberships-list");
    expect(screen.getByRole("link", { name: "Open the Staff and provider directory" })).toHaveAttribute("href", "/staff-management#staff-management");
    expect(screen.getByText(/Creating a staff profile does not link it to an OIDC login or tenant membership/)).toBeInTheDocument();
    expect(screen.getByText(/provider designation does not establish credential verification, clinical privileges or prescribing authority/)).toBeInTheDocument();
    expect(screen.getByText(/This environment does not send email/)).toBeInTheDocument();
  });

  it("makes invitation the primary onboarding path and keeps direct OIDC linking advanced", async () => {
    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByRole("heading", { name: "Invitations" })).toBeInTheDocument();
    const advanced = screen.getByText("Manually link an existing identity").closest("details");
    expect(advanced).not.toHaveAttribute("open");
    expect(screen.queryByLabelText("OIDC subject *")).not.toBeVisible();
    fireEvent.click(screen.getByText("Manually link an existing identity"));
    expect(screen.getByLabelText("OIDC subject *")).toBeVisible();
  });

  it("defers membership, role and invitation requests until the workspace becomes active", async () => {
    const view = render(<TenantMembershipManagement {...props} isActive={false} />);

    expect(listTenantMemberships).not.toHaveBeenCalled();
    expect(listTenantRoles).not.toHaveBeenCalled();
    expect(listTenantInvitations).not.toHaveBeenCalled();
    expect(listDepartments).not.toHaveBeenCalled();

    view.rerender(<TenantMembershipManagement {...props} isActive />);
    await waitFor(() => {
      expect(listTenantMemberships).toHaveBeenCalledWith(
        "https://api.example.test", "test-token", "tenant-1", 1
      );
      expect(listTenantRoles).toHaveBeenCalledWith(
        "https://api.example.test", "test-token", "tenant-1"
      );
      expect(listTenantInvitations).toHaveBeenCalledWith(
        "https://api.example.test", "test-token", "tenant-1", 1
      );
    });
  });

  it("loads tenant memberships with current role and organization scope", async () => {
    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByText("another-user-subject")).toBeInTheDocument();
    expect(screen.getByText("OIDC identity")).toBeInTheDocument();
    expect(screen.queryByText(/Legacy role:/)).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    expect((await screen.findAllByText("Facility Viewer")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("City Hospital").length).toBeGreaterThan(0);
    expect(listTenantMemberships).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", 1
    );
    expect(listTenantRoles).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1"
    );
  });

  it("creates a membership using the validated issuer and selected department scope", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(screen.getByText("Manually link an existing identity"));

    fireEvent.change(screen.getByLabelText("OIDC subject *"), {
      target: { value: "new-user-subject" }
    });
    fireEvent.change(screen.getByLabelText("Tenant role"), {
      target: { value: "ClinicalUser" }
    });
    fireEvent.change(document.getElementById("membership-create-scope-type-0")!, {
      target: { value: "Department" }
    });

    await screen.findByRole("option", { name: "Medicine · MED" });
    fireEvent.change(document.getElementById("membership-create-scope-department-0")!, {
      target: { value: "department-1" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create membership" }));

    await waitFor(() => expect(createTenantMembership).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      {
        issuer: "https://identity.example.test",
        subject: "new-user-subject",
        role: "ClinicalUser",
        scopes: [{ scopeType: "Department", hospitalId: hospital.id, departmentId: "department-1" }]
      }
    ));
    expect(await screen.findByText("Membership created.")).toBeInTheDocument();
  });

  it("updates role and scopes while preserving the membership identity", async () => {
    render(<TenantMembershipManagement {...props} />);

    await screen.findByRole("option", { name: "Facility Manager" });
    fireEvent.click(await screen.findByRole("button", { name: "Edit membership access" }));
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "FacilityManager" } });
    fireEvent.click(screen.getByRole("button", { name: "Save access" }));

    await waitFor(() => expect(updateTenantMembership).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      membership.id,
      { role: "FacilityManager", scopes: hospitalScope }
    ));
    expect(await screen.findByText("Membership access updated.")).toBeInTheDocument();
  });

  it("requires confirmation before deactivating a membership", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
    const confirmation = screen.getByRole("group", {
      name: "Deactivate membership for another-user-subject?"
    });
    expect(confirmation).toBeInTheDocument();
    expect(confirmation).toHaveAccessibleName("Deactivate membership for another-user-subject?");
    expect(screen.getByRole("button", { name: "Confirm deactivation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(deactivateTenantMembership).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(deactivateTenantMembership).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", membership.id
    ));
  });

  it("does not offer self-management actions for the current identity", async () => {
    const ownMembership = { ...membership, subject: props.currentSubject };
    vi.mocked(listTenantMemberships).mockResolvedValue(page([ownMembership]));
    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByText("Your account")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit membership access" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Deactivate" })).toBeDisabled();
  });

  it("announces membership list failures through the alert role", async () => {
    vi.mocked(listTenantMemberships).mockRejectedValueOnce(new Error("Membership service unavailable."));

    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Membership service unavailable.");
  });

  it("announces a rejected membership mutation and preserves the form for correction", async () => {
    const { ApiError } = await import("../../api/heapcare");
    vi.mocked(createTenantMembership).mockRejectedValueOnce(new ApiError(409));

    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(screen.getByText("Manually link an existing identity"));
    await screen.findByRole("option", { name: "Facility Viewer" });
    fireEvent.change(screen.getByLabelText("OIDC subject *"), {
      target: { value: "conflicting-user-subject" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create membership" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The membership changed or a protected administrator rule prevents this action."
    );
    expect(screen.getByLabelText("OIDC subject *")).toHaveValue("conflicting-user-subject");
    expect(createTenantMembership).toHaveBeenCalledTimes(1);
  });

  it("explains that a Development hand-off is not an email delivery", async () => {
    const invitation: TenantInvitation = {
      id: "invitation-development",
      invitedEmail: "local.staff@example.test",
      status: "Pending",
      expiresAtUtc: "2026-12-06T00:00:00Z",
      createdAtUtc: "2026-11-30T00:00:00Z",
      acceptedAtUtc: null,
      revokedAtUtc: null,
      reason: "Local invitation hand-off test.",
      roleAssignments: [{
        roleCode: "FacilityViewer",
        effectiveFromUtc: "2026-11-30T00:00:00Z",
        effectiveUntilUtc: null,
        scopes: hospitalScope
      }],
      localSecret: null,
      deliveryStatus: "DevelopmentHandOff"
    };
    vi.mocked(listTenantInvitations).mockResolvedValue({
      items: [invitation], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });

    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByText("Development-only hand-off; no email was sent.")).toBeInTheDocument();
    expect(screen.queryByText("DevelopmentHandOff")).not.toBeInTheDocument();
  });

  it("loads subsequent invitation pages without replacing earlier invitations", { timeout: 15000 }, async () => {
    const makeInvitation = (number: number): TenantInvitation => ({
      id: `invitation-${number}`,
      invitedEmail: `staff-${number}@example.test`,
      status: "Pending",
      expiresAtUtc: "2027-01-10T00:00:00Z",
      createdAtUtc: "2026-12-19T00:00:00Z",
      acceptedAtUtc: null,
      revokedAtUtc: null,
      reason: "Invitation pagination regression.",
      roleAssignments: [],
      localSecret: null,
      deliveryStatus: "NotConfigured"
    });
    const firstPage = Array.from({ length: 50 }, (_, index) => makeInvitation(index + 1));
    const secondPage = [makeInvitation(51)];
    vi.mocked(listTenantInvitations)
      .mockResolvedValueOnce({ items: firstPage, page: 1, pageSize: 50, totalCount: 51, totalPages: 2 })
      .mockResolvedValueOnce({ items: secondPage, page: 2, pageSize: 50, totalCount: 51, totalPages: 2 });

    render(<TenantMembershipManagement {...props} />);

    expect(await screen.findByText("staff-1@example.test")).toBeInTheDocument();
    expect(screen.getByText("Showing 50 of 51 invitations")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more invitations" }));

    expect(await screen.findByText("staff-51@example.test")).toBeInTheDocument();
    expect(screen.getByText("staff-1@example.test")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more invitations" })).not.toBeInTheDocument();
    expect(listTenantInvitations).toHaveBeenNthCalledWith(
      2, "https://api.example.test", "test-token", "tenant-1", 2
    );
  });

  it("creates an invitation with independent roles and makes delivery status explicit", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.change(await screen.findByLabelText("Invitee email *"), {
      target: { value: " New.Staff@Example.Test " }
    });
    fireEvent.change(screen.getByLabelText("Reason *", { selector: "#tenant-invitation-reason" }), {
      target: { value: "Invite the facility team member." }
    });

    await screen.findByLabelText("Role 1");
    fireEvent.change(screen.getByLabelText("Role 1"), { target: { value: "FacilityViewer" } });
    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));

    await waitFor(() => expect(createTenantInvitation).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      expect.objectContaining({
        invitedEmail: "new.staff@example.test",
        reason: "Invite the facility team member.",
        roleAssignments: [
          expect.objectContaining({
            roleCode: "FacilityViewer",
            scopes: [{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]
          })
        ],
        idempotencyKey: expect.any(String)
      })
    ));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Invitation created. No email was sent because a delivery provider is not configured."
    );
    expect(screen.queryByLabelText("Invitation secret")).not.toBeInTheDocument();
  });

  it("constrains a HospitalAdmin invitation to exactly one Hospital scope", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.change(await screen.findByLabelText("Invitee email *"), {
      target: { value: "hospital.admin@example.test" }
    });
    fireEvent.change(screen.getByLabelText("Reason *", { selector: "#tenant-invitation-reason" }), {
      target: { value: "Invite a hospital-scoped administrator." }
    });
    fireEvent.change(await screen.findByLabelText("Role 1"), { target: { value: "HospitalAdmin" } });

    expect(await screen.findByText(/HospitalAdmin must be assigned to exactly one Hospital/)).toBeInTheDocument();
    expect(screen.getByText("Organization scope for HospitalAdmin")).toBeInTheDocument();
    const invitationScopeSection = screen.getByText("Organization scope for HospitalAdmin").closest(".membership-scope-section");
    expect(invitationScopeSection?.querySelector("button.membership-add-scope")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Create invitation" }));
    await waitFor(() => expect(createTenantInvitation).toHaveBeenCalledWith(
      "https://api.example.test",
      "test-token",
      "tenant-1",
      expect.objectContaining({
        invitedEmail: "hospital.admin@example.test",
        roleAssignments: [expect.objectContaining({
          roleCode: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]
        })]
      })
    ));
  });

  it("reactivates an inactive membership after explicit confirmation", async () => {
    vi.mocked(listTenantMemberships).mockResolvedValue(page([{ ...membership, isActive: false }]));
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Reactivate" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm reactivation" }));

    await waitFor(() => expect(reactivateTenantMembership).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", membership.id
    ));
  });

  it("shows append-only role assignment history with actor, reason and before/after scopes", async () => {
    render(<TenantMembershipManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    fireEvent.click(await screen.findByRole("button", { name: "View access history" }));

    expect(await screen.findByRole("region", { name: "FacilityViewer access history" })).toBeInTheDocument();
    expect(await screen.findByText("ScopesUpdated")).toBeInTheDocument();
    expect(screen.getByText("Moved the user to the Medicine department.")).toBeInTheDocument();
    expect(screen.getByText("Changed by: hospital-admin-subject")).toBeInTheDocument();
    expect(screen.getByText(/Before: FacilityViewer · Active/)).toBeInTheDocument();
    expect(screen.getByText(/After: FacilityViewer · Active/)).toBeInTheDocument();
    expect(listTenantRoleAssignmentHistory).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", membership.id, "assignment-viewer", 1
    );
  });

  it("paginates role assignment history so every audit event is reachable", async () => {
    vi.mocked(listTenantRoleAssignmentHistory).mockReset();
    const snapshot = {
      roleCode: "FacilityViewer", status: "Active", effectiveFromUtc: "2026-11-26T00:00:00Z",
      effectiveUntilUtc: null, scopes: hospitalScope
    };
    const auditEntry = (id: string, action: string) => ({
      id, action, actorIssuer: "https://identity.example.test", actorSubject: "hospital-admin-subject",
      reason: "Access review", previousState: snapshot, newState: snapshot,
      changedAtUtc: "2026-11-29T10:00:00Z"
    });
    vi.mocked(listTenantRoleAssignmentHistory)
      .mockResolvedValueOnce({ items: [auditEntry("history-1", "ScopesUpdated")], page: 1, pageSize: 50, totalCount: 51, totalPages: 2 })
      .mockResolvedValueOnce({ items: [auditEntry("history-51", "RoleRevoked")], page: 2, pageSize: 50, totalCount: 51, totalPages: 2 });

    render(<TenantMembershipManagement {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Manage role assignments" }));
    fireEvent.click(await screen.findByRole("button", { name: "View access history" }));

    expect(await screen.findByText("Page 1 of 2 · 51 changes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next history page" }));
    expect(await screen.findByText("Page 2 of 2 · 51 changes")).toBeInTheDocument();
    expect(await screen.findByText("RoleRevoked")).toBeInTheDocument();
    expect(listTenantRoleAssignmentHistory).toHaveBeenNthCalledWith(
      2, "https://api.example.test", "test-token", "tenant-1", membership.id, "assignment-viewer", 2
    );
  });


});
