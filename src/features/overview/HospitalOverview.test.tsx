import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, getDailyCollectionReport, getPatientIdentifierPolicy, listAppointments, listBillingServiceItems, listQueue, listStaffProfiles, listTenantMemberships } from "../../api/heapcare";
import { HospitalOverview } from "./HospitalOverview";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) { super(`API ${status}`); }
  },
  getDailyCollectionReport: vi.fn(),
  getPatientIdentifierPolicy: vi.fn(),
  listAppointments: vi.fn(),
  listBillingServiceItems: vi.fn(),
  listQueue: vi.fn(),
  listStaffProfiles: vi.fn(),
  listTenantMemberships: vi.fn()
}));

const appointments = vi.mocked(listAppointments);
const queue = vi.mocked(listQueue);
const collection = vi.mocked(getDailyCollectionReport);
const mrnPolicy = vi.mocked(getPatientIdentifierPolicy);
const billingItems = vi.mocked(listBillingServiceItems);
const staffProfiles = vi.mocked(listStaffProfiles);
const memberships = vi.mocked(listTenantMemberships);
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "Akola General Hospital",
  departments: [{ id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" }],
  timeZoneId: "Asia/Kolkata",
  primaryRole: "HospitalAdmin",
  canReadAppointments: true,
  canManageAppointments: true,
  canReadQueue: true,
  canRegisterPatients: true,
  canReadClinical: true,
  canReadCollection: true,
  canReadBilling: true,
  canReadPatients: true,
  canReadStaff: true,
  canReadFacilities: true,
  canReadIdentifierPolicy: true,
  canReadBillingCatalogue: true,
  canManageMemberships: true
};

describe("hospital operations overview", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    appointments.mockResolvedValue({ items: [], page: 1, pageSize: 25, totalCount: 14, totalPages: 1 });
    queue.mockResolvedValue({ items: [], page: 1, pageSize: 50, totalCount: 7, totalPages: 1 });
    collection.mockResolvedValue({ businessDate: "2026-11-26", timeZoneId: "Asia/Kolkata", totalCollected: 2500, byMethod: { Cash: 1500, UPI: 1000 }, paymentCount: 5 });
    mrnPolicy.mockResolvedValue({ hospitalId: "hospital-1", prefix: "AKL", numberLength: 6 });
    staffProfiles.mockResolvedValue({
      items: [{
        id: "staff-1", staffCode: "S-001", givenName: "Hidden", middleName: null, familyName: "Name",
        providerDesignation: "Consultant", isActive: true, createdAtUtc: "2026-01-01T00:00:00Z",
        updatedAtUtc: "2026-01-01T00:00:00Z",
        assignments: [{
          id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1",
          effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true
        }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    billingItems.mockResolvedValue([{
      id: "service-1", hospitalId: "hospital-1", code: "CONSULT", name: "Consultation",
      category: "Clinical", unitPrice: 500, isActive: true
    }]);
    memberships.mockResolvedValue({
      items: [{
        id: "membership-1", issuer: "https://id.example.test", subject: "private-subject",
        userIdentityId: "identity-1",
        role: "FacilityManager", isActive: true,
        createdAtUtc: "2026-01-01T00:00:00Z", updatedAtUtc: "2026-01-01T00:00:00Z",
        scopes: [{ scopeType: "Hospital", hospitalId: "hospital-1", departmentId: null }]
      }],
      page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
  });

  it("shows role-prioritized start actions based only on the current membership capabilities", () => {
    render(<HospitalOverview {...props} />);
    expect(screen.getByRole("heading", { name: "Start with your work" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open workspace", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open workspace/ })).toHaveAttribute("href", "#overview-setup-title");
    expect(screen.getByRole("link", { name: "Find a patient" })).toHaveAttribute("href", "#reception");
    expect(screen.getByRole("link", { name: "Register a new patient" })).toHaveAttribute("href", "#patient-registration");
  });

  it("does not show a shortcut for a workspace the membership cannot access", () => {
    render(<HospitalOverview
      {...props}
      canReadPatients={false}
      canRegisterPatients={false}
      canManageAppointments={false}
      canReadAppointments={false}
      canReadQueue={false}
      canReadClinical={false}
      canReadBilling={false}
      canReadFacilities={false}
      canReadStaff={false}
      canManageMemberships={false}
    />);
    expect(screen.queryByRole("link", { name: "Find a patient" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Register a new patient" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Appointments" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Department queue" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Clinical workspace" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Billing" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Hospital structure" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Staff and providers" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Team access" })).not.toBeInTheDocument();
  });

  it("prioritizes clinical workspace first for the Clinical User role", () => {
    render(<HospitalOverview {...props} primaryRole="ClinicalUser" />);
    const links = screen.getAllByRole("link", { name: "Open workspace" });
    expect(links[0]).toHaveAttribute("href", "#clinical");
  });

  it("shows department appointment and queue totals plus hospital-wide collection", async () => {
    render(<HospitalOverview {...props} />);
    expect(await screen.findByText("14")).toBeInTheDocument();
    expect(await screen.findByText("7")).toBeInTheDocument();
    expect(await screen.findByText("₹2,500")).toBeInTheDocument();
    await waitFor(() => {
      expect(appointments).toHaveBeenCalledWith(
        props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
        "department-1", expect.any(String), expect.any(String)
      );
      expect(queue).toHaveBeenCalledWith(
        props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
        "department-1", expect.any(String)
      );
      expect(collection).toHaveBeenCalledWith(
        props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
        expect.any(String), "Asia/Kolkata"
      );
    });
  });


  it("shows permission-aware setup checks without exposing staff or membership identities", async () => {
    render(<HospitalOverview {...props} isActive />);

    expect(await screen.findByRole("heading", { name: "Hospital setup checklist" })).toBeInTheDocument();
    expect(await screen.findByText("An MRN policy is configured with a 6-digit sequence.")).toBeInTheDocument();
    expect(await screen.findByText(/active profile\(s\) in the visible page have a current assignment at this hospital/)).toBeInTheDocument();
    expect(await screen.findByText(/1 active service item\(s\) are visible/)).toBeInTheDocument();
    expect(await screen.findByText(/1 active membership\(s\) are visible on the first page/)).toBeInTheDocument();
    expect(screen.queryByText("Hidden Name")).not.toBeInTheDocument();
    expect(screen.queryByText("private-subject")).not.toBeInTheDocument();
    expect(mrnPolicy).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId, props.hospitalId);
    expect(staffProfiles).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId);
    expect(billingItems).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId, props.hospitalId);
    expect(memberships).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId);
  });

  it("marks a missing MRN policy as setup needed instead of treating it as an API failure", async () => {
    mrnPolicy.mockRejectedValue(new ApiError(404));
    render(<HospitalOverview {...props} isActive />);

    expect(await screen.findByText("No MRN policy is configured for this hospital.")).toBeInTheDocument();
  });

  it("does not call setup APIs when the current membership lacks the corresponding permission", async () => {
    render(<HospitalOverview
      {...props}
      isActive
      canReadFacilities={false}
      canReadIdentifierPolicy={false}
      canReadStaff={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);

    expect(await screen.findAllByText("Not verified")).toHaveLength(5);
    expect(mrnPolicy).not.toHaveBeenCalled();
    expect(staffProfiles).not.toHaveBeenCalled();
    expect(billingItems).not.toHaveBeenCalled();
    expect(memberships).not.toHaveBeenCalled();
  });

  it("refreshes metrics when the user returns to the Overview workspace", async () => {
    const { rerender } = render(<HospitalOverview {...props} isActive={false} />);
    await waitFor(() => expect(appointments).toHaveBeenCalledTimes(1));
    rerender(<HospitalOverview {...props} isActive />);
    await waitFor(() => expect(appointments).toHaveBeenCalledTimes(2));
  });

  it("does not show shortcuts for modules the membership cannot read", async () => {
    render(<HospitalOverview {...props} canReadPatients={false} canReadStaff={false} canReadBilling={false} canReadAppointments={false} canReadQueue={false} canReadCollection />);
    expect(await screen.findByText("₹2,500")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Appointments/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Queue/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Reception/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Workforce/ })).not.toBeInTheDocument();
  });
});
