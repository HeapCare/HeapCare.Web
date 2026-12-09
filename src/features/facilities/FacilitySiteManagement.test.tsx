import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createFacilitySite,
  linkFacilitySiteCareFacility,
  listFacilitySites,
  updateFacilitySite
} from "../../api/heapcare";
import type { FacilitySite, Page, UserTenantRoleAssignment } from "../../api/heapcare";
import { FacilitySiteManagement } from "./FacilitySiteManagement";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    createFacilitySite: vi.fn(),
    linkFacilitySiteCareFacility: vi.fn(),
    listFacilitySites: vi.fn(),
    updateFacilitySite: vi.fn()
  };
});

const tenantAssignment: UserTenantRoleAssignment = {
  assignmentId: "assignment-tenant",
  roleId: "role-tenant-admin",
  roleCode: "TenantAdmin",
  status: "Active",
  effectiveFromUtc: "2026-12-01T00:00:00Z",
  effectiveUntilUtc: null,
  scopes: [{ scopeType: "Tenant", hospitalId: null, departmentId: null }],
  permissions: ["facility.read", "facility.write"]
};

const hospitalOnlyAssignment: UserTenantRoleAssignment = {
  ...tenantAssignment,
  assignmentId: "assignment-hospital",
  roleCode: "HospitalAdmin",
  scopes: [{ scopeType: "Hospital", hospitalId: "hospital-1", departmentId: null }]
};

const hospitalSite: FacilitySite = {
  id: "site-hospital",
  name: "Central Hospital",
  code: "CENTRAL",
  siteKind: "Hospital",
  parentSiteId: null,
  timeZoneId: "Asia/Kolkata",
  isActive: true,
  careFacilities: [{
    careFacilityId: "care-facility-1",
    name: "Central Hospital",
    kind: "Hospital",
    isPrimary: true
  }]
};

const branchSite: FacilitySite = {
  id: "site-branch",
  name: "North Branch",
  code: "NORTH",
  siteKind: "Branch",
  parentSiteId: "site-hospital",
  timeZoneId: "Asia/Kolkata",
  isActive: true,
  careFacilities: []
};

const sitePage = (items: FacilitySite[], totalCount = items.length): Page<FacilitySite> => ({
  items, page: 1, pageSize: 100, totalCount, totalPages: totalCount ? Math.ceil(totalCount / 100) : 0
});

const baseProps = {
  baseUrl: "https://api.example.test",
  accessToken: "test-token",
  tenantId: "tenant-1",
  roleAssignments: [tenantAssignment]
};

describe("FacilitySiteManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listFacilitySites).mockResolvedValue(sitePage([hospitalSite]));
    vi.mocked(createFacilitySite).mockResolvedValue(branchSite);
    vi.mocked(updateFacilitySite).mockResolvedValue(branchSite);
    vi.mocked(linkFacilitySiteCareFacility).mockResolvedValue({
      ...branchSite,
      careFacilities: [{
        careFacilityId: "care-facility-1",
        name: "Central Hospital",
        kind: "Hospital",
        isPrimary: true
      }]
    });
  });

  it("lists tenant-owned physical sites and clearly separates operating ownership", async () => {
    render(<FacilitySiteManagement {...baseProps} />);
    expect(await screen.findByText("Central Hospital", { selector: ".facility-sites-title-line > strong" })).toBeInTheDocument();
    expect(screen.getByText("Hospital", { selector: ".facility-site-kind" })).toBeInTheDocument();
    expect(screen.getByText("Primary site")).toBeInTheDocument();
    expect(screen.getByText(/does not grant access to its records/i)).toBeInTheDocument();
    expect(listFacilitySites).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, 1, 100
    );
  });

  it("fails closed when facility.read and Tenant scope are not on the same assignment", () => {
    render(<FacilitySiteManagement {...baseProps} roleAssignments={[hospitalOnlyAssignment]} />);
    expect(screen.queryByRole("heading", { name: "Physical sites and branches" })).not.toBeInTheDocument();
    expect(listFacilitySites).not.toHaveBeenCalled();
  });

  it("keeps the registry read-only when no Tenant-scoped facility.write assignment exists", async () => {
    const readOnly: UserTenantRoleAssignment = {
      ...tenantAssignment,
      permissions: ["facility.read"]
    };
    render(<FacilitySiteManagement {...baseProps} roleAssignments={[readOnly]} />);
    expect(await screen.findByText("Central Hospital", { selector: ".facility-sites-title-line > strong" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Site name *")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save association" })).not.toBeInTheDocument();
  });

  it("creates a child Branch using the existing site as parent", async () => {
    render(<FacilitySiteManagement {...baseProps} />);
    await screen.findByText("Central Hospital", { selector: ".facility-sites-title-line > strong" });

    fireEvent.change(screen.getByLabelText("Site name *"), { target: { value: "North Branch" } });
    fireEvent.change(screen.getByLabelText("Site code"), { target: { value: "north" } });
    fireEvent.change(screen.getByLabelText("Site type"), { target: { value: "Branch" } });
    fireEvent.change(screen.getByLabelText("Parent site"), { target: { value: "site-hospital" } });
    fireEvent.change(screen.getByLabelText("Time zone"), { target: { value: "Asia/Kolkata" } });
    fireEvent.click(screen.getByRole("button", { name: "Create site" }));

    await waitFor(() => expect(createFacilitySite).toHaveBeenCalledWith(
      baseProps.baseUrl,
      baseProps.accessToken,
      baseProps.tenantId,
      {
        name: "North Branch",
        code: "NORTH",
        siteKind: "Branch",
        parentSiteId: "site-hospital",
        timeZoneId: "Asia/Kolkata",
        isActive: true
      }
    ));
  });

  it("updates a selected site without exposing physical deletion", async () => {
    render(<FacilitySiteManagement {...baseProps} />);
    await screen.findByText("Central Hospital", { selector: ".facility-sites-title-line > strong" });
    fireEvent.click(screen.getByRole("button", { name: "Edit Central Hospital" }));
    fireEvent.change(screen.getByLabelText("Site name *"), { target: { value: "Central Hospital Campus" } });
    fireEvent.click(screen.getByRole("button", { name: "Save site" }));

    await waitFor(() => expect(updateFacilitySite).toHaveBeenCalledWith(
      baseProps.baseUrl,
      baseProps.accessToken,
      baseProps.tenantId,
      hospitalSite.id,
      expect.objectContaining({ name: "Central Hospital Campus" })
    ));
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });

  it("links a CareFacility to a physical site and can promote the association to primary", async () => {
    render(<FacilitySiteManagement {...baseProps} />);
    await screen.findByText("Central Hospital", { selector: ".facility-sites-title-line > strong" });

    fireEvent.change(screen.getByLabelText("Physical site"), { target: { value: "site-hospital" } });
    fireEvent.change(screen.getByLabelText("Operating facility"), { target: { value: "care-facility-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save association" }));

    await waitFor(() => expect(linkFacilitySiteCareFacility).toHaveBeenCalledWith(
      baseProps.baseUrl,
      baseProps.accessToken,
      baseProps.tenantId,
      "site-hospital",
      "care-facility-1",
      true
    ));
  });

  it("shows a metadata-only empty state without offering delete actions", async () => {
    vi.mocked(listFacilitySites).mockResolvedValue(sitePage([], 0));
    render(<FacilitySiteManagement {...baseProps} />);
    expect(await screen.findByText(/No physical sites are registered/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
  });
});
