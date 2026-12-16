import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, getCurrentUserStaffContext, getDailyCollectionReport, getPatientIdentifierPolicy, listAppointments, listBillingServiceItems, listPendingInvoiceVisits, listQueue, listStaffProfiles, listTenantMemberships } from "../../api/heapcare";
import { HospitalOverview } from "./HospitalOverview";
import { getBusinessDate } from "../../utils/businessDate";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) { super(`API ${status}`); }
  },
  getCurrentUserStaffContext: vi.fn(),
  getDailyCollectionReport: vi.fn(),
  getPatientIdentifierPolicy: vi.fn(),
  listAppointments: vi.fn(),
  listBillingServiceItems: vi.fn(),
  listPendingInvoiceVisits: vi.fn(),
  listQueue: vi.fn(),
  listStaffProfiles: vi.fn(),
  listTenantMemberships: vi.fn()
}));

const currentStaffContext = vi.mocked(getCurrentUserStaffContext);
const appointments = vi.mocked(listAppointments);
const queue = vi.mocked(listQueue);
const collection = vi.mocked(getDailyCollectionReport);
const mrnPolicy = vi.mocked(getPatientIdentifierPolicy);
const billingItems = vi.mocked(listBillingServiceItems);
const pendingInvoices = vi.mocked(listPendingInvoiceVisits);
const staffProfiles = vi.mocked(listStaffProfiles);
const memberships = vi.mocked(listTenantMemberships);
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "Akola General Hospital",
  departments: [{ id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" }],
  preferredDepartmentId: "department-1",
  onDepartmentChange: vi.fn(),
  onOpenClinicalWorkItem: vi.fn(),
  onOpenBillingWorkItem: vi.fn(),
  timeZoneId: "Asia/Kolkata",
  primaryRole: "HospitalAdmin",
  canReadAppointments: true,
  canPublishAvailability: false,
  canReadQueue: true,
  canManageQueue: true,
  canRegisterPatients: true,
  canReadClinical: true,
  canManageClinicalEncounter: false,
  canOpenAdmissions: false,
  canReadCollection: true,
  canReadBilling: true,
  canManageBilling: true,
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
    currentStaffContext.mockResolvedValue({ staffProfileId: "staff-self", assignments: [] });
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
    pendingInvoices.mockResolvedValue({ items: [], page: 1, pageSize: 5, totalCount: 0 });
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
    render(<HospitalOverview {...props} primaryRole="PatientRegistrar" />);
    expect(screen.getByRole("heading", { name: "Start with your work" })).toBeInTheDocument();
    expect(screen.getByText(/Your current permissions cover Patient desk, appointment coordination, clinical care, queue operations/)).toBeInTheDocument();
    expect(screen.getByText(/Start with the recommended first step below/)).toBeInTheDocument();
    expect(screen.getByText("RECOMMENDED FIRST STEP")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Find a patient" })).toHaveAttribute("href", "#reception");
    expect(screen.getByRole("link", { name: "Open Register a new patient" })).toHaveAttribute("href", "#patient-registration");
    expect(screen.getByRole("link", { name: "Open Appointments" })).toHaveAttribute("href", "#appointment-management");
    expect(screen.getByRole("link", { name: "Open Department queue" })).toHaveAttribute("href", "#queue");
  });

  it("uses the role-prioritized start actions as the single shortcut surface", () => {
    render(<HospitalOverview {...props} primaryRole="PatientRegistrar" />);

    const dailyWork = screen.getByRole("region", { name: "Daily work" });
    expect(within(dailyWork).getByRole("link", { name: "Open Appointments" }))
      .toHaveAttribute("href", "#appointment-management");
    expect(within(dailyWork).getByRole("link", { name: "Open Department queue" }))
      .toHaveAttribute("href", "#queue");

    expect(screen.queryByText("QUICK ACCESS")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open schedule overview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open patient flow" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open financial summary" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open patient search" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Open workforce directory" })).not.toBeInTheDocument();
  });

  it("separates everyday tasks from setup and administration for multi-capability users", () => {
    render(<HospitalOverview {...props} primaryRole="HospitalAdmin" />);

    const dailyWork = screen.getByRole("region", { name: "Daily work" });
    expect(within(dailyWork).getByRole("link", { name: "Open Find a patient" })).toHaveAttribute("href", "#reception");
    expect(within(dailyWork).getByRole("link", { name: "Open Appointments" })).toHaveAttribute("href", "#appointment-management");
    expect(within(dailyWork).queryByRole("link", { name: "Open Hospital structure" })).not.toBeInTheDocument();
    expect(within(dailyWork).queryByText("RECOMMENDED FIRST STEP")).not.toBeInTheDocument();

    const administration = screen.getByRole("region", { name: "Hospital setup and access" });
    expect(within(administration).getByText("RECOMMENDED FIRST STEP")).toBeInTheDocument();
    expect(within(administration).getByRole("link", { name: "Open Hospital structure" })).toHaveAttribute("href", "#facilities");
    expect(within(administration).getByRole("link", { name: "Open Team access" })).toHaveAttribute("href", "#memberships");
  });

  it("does not show the setup-and-administration group when no administrative workspace is permitted", () => {
    render(<HospitalOverview
      {...props}
      primaryRole="PatientRegistrar"
      canReadFacilities={false}
      canReadStaff={false}
      canManageMemberships={false}
    />);

    expect(screen.getByRole("region", { name: "Daily work" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Hospital setup and access" })).not.toBeInTheDocument();
  });

  it("shows the appointment workspace for availability publishers without appointment-list access", () => {
    render(<HospitalOverview
      {...props}
      canReadAppointments={false}
      canPublishAvailability
      canReadPatients={false}
      canRegisterPatients={false}
      canReadQueue={false}
      canReadClinical={false}
      canOpenAdmissions={false}
      canReadBilling={false}
      canManageBilling={false}
      canReadFacilities={false}
      canReadStaff={false}
      canManageMemberships={false}
    />);
    expect(screen.getByRole("link", { name: "Open Appointments" })).toHaveAttribute("href", "#appointment-management");
  });

  it("does not show a shortcut for a workspace the membership cannot access", () => {
    render(<HospitalOverview
      {...props}
      primaryRole="CustomRole"
      canReadPatients={false}
      canRegisterPatients={false}
      canReadAppointments={false}
      canReadQueue={false}
      canReadClinical={false}
      canReadBilling={false}
      canManageBilling={false}
      canReadFacilities={false}
      canReadStaff={false}
      canManageMemberships={false}
    />);
    expect(screen.queryAllByRole("link", { name: /^Open / })).toHaveLength(0);
  });

  it("shows an IPD admission shortcut only when the selected membership can open admissions", () => {
    render(<HospitalOverview
      {...props}
      primaryRole="AdmissionCoordinator"
      canReadPatients={false}
      canRegisterPatients={false}
      canReadAppointments={false}
      canReadQueue={false}
      canReadClinical={false}
      canOpenAdmissions
      canReadBilling={false}
      canManageBilling={false}
      canReadStaff={false}
      canReadFacilities={false}
      canReadIdentifierPolicy={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);
    const action = screen.getByRole("link", { name: "Open IPD admission requests" });
    expect(action).toHaveAttribute("href", "#admissions");
    expect(screen.getByText(/Approval and bed placement remain separate authorized steps/)).toBeInTheDocument();
    expect(screen.getByText(/Use IPD admissions to review requests in your assigned hospital scope/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /^Open / })).toHaveLength(1);
  });

  it("does not show the IPD admission shortcut when the current membership cannot open admissions", () => {
    render(<HospitalOverview {...props} canOpenAdmissions={false} />);
    expect(screen.queryByRole("link", { name: "Open IPD admission requests" })).not.toBeInTheDocument();
  });

  it("prioritizes clinical workspace first for the Clinical User role", () => {
    render(<HospitalOverview {...props} primaryRole="ClinicalUser" />);
    expect(screen.getByRole("link", { name: "Open Clinical workspace" })).toHaveAttribute("href", "#clinical");
  });

  it("keeps the Overview department selector synchronized with the shared workspace context", () => {
    const onDepartmentChange = vi.fn();
    render(<HospitalOverview
      {...props}
      departments={[
        { id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" },
        { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" }
      ]}
      preferredDepartmentId="department-1"
      onDepartmentChange={onDepartmentChange}
    />);

    const selector = screen.getByRole("combobox", { name: "Department" });
    expect(selector).toHaveValue("department-1");
    fireEvent.change(selector, { target: { value: "department-2" } });
    expect(onDepartmentChange).toHaveBeenCalledWith("department-2");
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

  it("gives a HospitalAdmin one permission-aware next setup step", async () => {
    mrnPolicy.mockRejectedValue(new ApiError(404));
    render(<HospitalOverview {...props} isActive />);

    const guide = await screen.findByRole("region", { name: "Recommended next step" });
    expect(within(guide).getByText("Patient identifier policy")).toBeInTheDocument();
    expect(within(guide).getByText("Setup needed")).toBeInTheDocument();
    expect(within(guide).getByRole("link", { name: "Review Patient identifier policy" }))
      .toHaveAttribute("href", "#mrn-policy");
    expect(within(guide).getByText(/not a setup certification/)).toBeInTheDocument();
  });

  it("uses only setup areas assigned to a FacilityManager when choosing the next step", async () => {
    render(<HospitalOverview {...props} primaryRole="FacilityManager" isActive />);

    const guide = await screen.findByRole("region", { name: "Recommended next step" });
    expect(within(guide).getByText("Hospital structure")).toBeInTheDocument();
    expect(within(guide).queryByText("Billing service catalogue")).not.toBeInTheDocument();
    expect(within(guide).queryByText("Team access")).not.toBeInTheDocument();
    expect(within(guide).getByRole("link", { name: "Review Hospital structure" }))
      .toHaveAttribute("href", "#facilities");
  });

  it("marks a missing MRN policy as setup needed instead of treating it as an API failure", async () => {
    mrnPolicy.mockRejectedValue(new ApiError(404));
    render(<HospitalOverview {...props} isActive />);

    const setupPanel = screen.getByRole("region", { name: "Hospital setup checklist" });
    expect(await within(setupPanel).findByText("No MRN policy is configured for this hospital.")).toBeInTheDocument();
  });

  it("hides setup checks when the membership cannot read any setup area", async () => {
    render(<HospitalOverview
      {...props}
      isActive
      canReadFacilities={false}
      canReadIdentifierPolicy={false}
      canReadStaff={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);

    expect(screen.queryByRole("heading", { name: "Hospital setup checklist" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recommended next step" })).not.toBeInTheDocument();
    expect(screen.queryByText("Not verified")).not.toBeInTheDocument();
    expect(mrnPolicy).not.toHaveBeenCalled();
    expect(staffProfiles).not.toHaveBeenCalled();
    expect(billingItems).not.toHaveBeenCalled();
    expect(memberships).not.toHaveBeenCalled();
  });

  it("shows only setup areas the current membership can inspect", async () => {
    render(<HospitalOverview
      {...props}
      primaryRole="PatientRegistrar"
      isActive
      canReadFacilities
      canReadIdentifierPolicy={false}
      canReadStaff={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);

    const setupPanel = screen.getByRole("region", { name: "Hospital setup checklist" });
    expect(await within(setupPanel).findByText(/department\(s\) are visible/)).toBeInTheDocument();
    expect(within(setupPanel).queryByText("Patient identifier policy")).not.toBeInTheDocument();
    expect(within(setupPanel).queryByText("Staff and provider assignments")).not.toBeInTheDocument();
    expect(within(setupPanel).queryByText("Billing service catalogue")).not.toBeInTheDocument();
    expect(within(setupPanel).queryByText("Team access")).not.toBeInTheDocument();
  });

  it("refreshes metrics when the user returns to the Overview workspace", async () => {
    const { rerender } = render(<HospitalOverview {...props} isActive={false} />);
    await waitFor(() => expect(appointments).toHaveBeenCalledTimes(1));
    rerender(<HospitalOverview {...props} isActive />);
    await waitFor(() => expect(appointments).toHaveBeenCalledTimes(2));
  });

  it("does not show shortcuts for modules the membership cannot read", async () => {
    render(<HospitalOverview {...props} canReadPatients={false} canReadStaff={false} canReadBilling={false}
      canManageBilling={false} canReadAppointments={false} canReadQueue={false} canReadCollection />);
    expect(await screen.findByText("₹2,500")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Appointments/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Queue/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Reception/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Workforce/ })).not.toBeInTheDocument();
  });

  it("shows a status-only department activity preview without patient or provider identifiers", async () => {
    appointments.mockResolvedValue({
      items: [{
        id: "appointment-secret-id",
        hospitalId: props.hospitalId,
        departmentId: "department-1",
        patientId: "patient-secret-id",
        providerStaffId: "provider-secret-id",
        availabilitySessionId: "session-secret-id",
        slotStartsAtUtc: "2026-12-02T05:00:00Z",
        slotEndsAtUtc: "2026-12-02T05:30:00Z",
        status: "Booked",
        reason: "private appointment reason",
        createdAtUtc: "2026-12-01T00:00:00Z",
        rescheduledFromAppointmentId: null,
        timeZoneId: "Asia/Kolkata"
      }],
      page: 1, pageSize: 25, totalCount: 1, totalPages: 1
    });
    queue.mockResolvedValue({
      items: [{
        id: "queue-secret-id",
        hospitalId: props.hospitalId,
        departmentId: "department-1",
        queueDateLocal: "2026-12-02",
        tokenNumber: 14,
        status: "Waiting",
        checkedInAtUtc: "2026-12-02T04:00:00Z",
        calledAtUtc: null,
        startedAtUtc: null,
        completedAtUtc: null
      }],
      page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });

    render(<HospitalOverview {...props} />);
    expect(await screen.findByRole("region", { name: "Department activity" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hospital activity at a glance" })).toBeInTheDocument();
    expect(screen.getByText("ACTIVITY SNAPSHOT")).toBeInTheDocument();
    expect(screen.getByText(/Refresh to check for recent changes/)).toBeInTheDocument();
    expect(screen.getByText("COLLECTION TOTAL")).toBeInTheDocument();
    expect(screen.queryByText("LIVE ACTIVITY")).not.toBeInTheDocument();
    expect(screen.queryByText("COLLECTED TODAY")).not.toBeInTheDocument();
    expect(await screen.findByText("Booked")).toBeInTheDocument();
    expect(await screen.findByText(/10:30/)).toBeInTheDocument();
    const activity = screen.getByRole("region", { name: "Department activity" });
    expect(within(activity).getByText("Token 14")).toBeInTheDocument();
    expect(within(activity).getByText("Waiting")).toBeInTheDocument();

    const attention = screen.getByRole("region", { name: "Needs your action" });
    expect(within(attention).getByText("Token 14")).toBeInTheDocument();
    expect(within(attention).getByText("Ready to be called from the arrival queue.")).toBeInTheDocument();
    expect(within(attention).getByRole("link", { name: "Open arrival queue for token 14" })).toHaveAttribute("href", "#queue");

    for (const privateValue of [
      "appointment-secret-id", "queue-secret-id", "patient-secret-id",
      "provider-secret-id", "session-secret-id", "private appointment reason"
    ]) {
      expect(screen.queryByText(privateValue)).not.toBeInTheDocument();
    }
  });

  it("shows status-only in-progress work to clinical encounter managers without requiring queue.read", async () => {
    queue.mockResolvedValue({
      items: [
        {
          id: "clinical-visit-1", hospitalId: props.hospitalId, departmentId: "department-1",
          queueDateLocal: "2026-12-06", tokenNumber: 31, status: "InProgress",
          checkedInAtUtc: "2026-12-06T04:00:00Z", calledAtUtc: null,
          startedAtUtc: "2026-12-06T04:05:00Z", completedAtUtc: null
        },
        {
          id: "clinical-visit-completed", hospitalId: props.hospitalId, departmentId: "department-1",
          queueDateLocal: "2026-12-06", tokenNumber: 32, status: "Completed",
          checkedInAtUtc: "2026-12-06T04:10:00Z", calledAtUtc: null,
          startedAtUtc: "2026-12-06T04:12:00Z", completedAtUtc: "2026-12-06T04:30:00Z"
        },
        {
          id: "clinical-visit-waiting", hospitalId: props.hospitalId, departmentId: "department-1",
          queueDateLocal: "2026-12-06", tokenNumber: 33, status: "Waiting",
          checkedInAtUtc: "2026-12-06T04:15:00Z", calledAtUtc: null,
          startedAtUtc: null, completedAtUtc: null
        }
      ],
      page: 1, pageSize: 50, totalCount: 3, totalPages: 1
    });

    render(<HospitalOverview
      {...props}
      canReadAppointments={false}
      canReadQueue={false}
      canManageQueue={false}
      canReadClinical={true}
      canManageClinicalEncounter={true}
      canManageBilling={false}
      canReadCollection={false}
      canReadStaff={false}
      canReadFacilities={false}
      canReadIdentifierPolicy={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);

    const worklist = await screen.findByRole("region", { name: "Clinical work in progress" });
    expect(within(worklist).getByText("Token 31")).toBeInTheDocument();
    expect(within(worklist).getByText("In Progress")).toBeInTheDocument();
    expect(within(worklist).queryByText("Token 32")).not.toBeInTheDocument();
    expect(within(worklist).queryByText("Token 33")).not.toBeInTheDocument();
    const continueLink = within(worklist).getByRole("link", { name: "Open clinical worklist for token 31" });
    expect(continueLink).toHaveAttribute("href", "#clinical");
    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-06" } });
    // Changing the date clears the old result set while the refreshed queue
    // request is pending. Wait for the new row before following its hand-off.
    const refreshedContinueLink = await screen.findByRole("link", { name: "Open clinical worklist for token 31" });
    fireEvent.click(refreshedContinueLink);
    expect(props.onOpenClinicalWorkItem).toHaveBeenCalledWith("clinical-visit-1", "department-1", "2026-12-06");
    expect(within(worklist).getByText(/Confirm patient identity before reviewing chart details/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Department activity" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Needs your action" })).not.toBeInTheDocument();
    expect(queue).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      "department-1", expect.any(String)
    );
  });

  it("does not query or show clinical hand-offs without encounter.manage", async () => {
    render(<HospitalOverview
      {...props}
      canReadAppointments={false}
      canReadQueue={false}
      canManageQueue={false}
      canReadClinical={true}
      canManageClinicalEncounter={false}
      canManageBilling={false}
      canReadCollection={false}
      canReadStaff={false}
      canReadFacilities={false}
      canReadIdentifierPolicy={false}
      canReadBillingCatalogue={false}
      canManageMemberships={false}
    />);
    expect(screen.queryByRole("region", { name: "Clinical work in progress" })).not.toBeInTheDocument();
    expect(queue).not.toHaveBeenCalled();
  });

  it("does not show actionable queue hand-offs to a read-only queue membership", async () => {
    queue.mockResolvedValue({
      items: [{
        id: "queue-entry-1", hospitalId: props.hospitalId, departmentId: "department-1",
        queueDateLocal: "2026-12-02", tokenNumber: 21, status: "Waiting",
        checkedInAtUtc: "2026-12-02T04:00:00Z", calledAtUtc: null, startedAtUtc: null, completedAtUtc: null
      }],
      page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    render(<HospitalOverview {...props} canManageQueue={false} />);
    await waitFor(() => expect(queue).toHaveBeenCalled());
    expect(screen.queryByRole("region", { name: "Needs your action" })).not.toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "Department activity" })).toBeInTheDocument();
  });

  it("shows permission-scoped visits awaiting invoice without exposing patient or queue identifiers", async () => {
    pendingInvoices.mockResolvedValue({
      items: [
        { tokenNumber: 18, status: "InProgress", checkedInAtUtc: "2026-12-06T04:00:00Z" },
        { tokenNumber: 19, status: "Completed", checkedInAtUtc: "2026-12-06T04:10:00Z" }
      ],
      page: 1, pageSize: 5, totalCount: 2
    });
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "Visits awaiting invoice" });
    expect(within(worklist).getByText("Token 18")).toBeInTheDocument();
    expect(within(worklist).getByText("Token 19")).toBeInTheDocument();
    expect(within(worklist).getByText("In Progress")).toBeInTheDocument();
    expect(within(worklist).getByText("Completed")).toBeInTheDocument();
    const billingLink = within(worklist).getByRole("link", { name: "Open billing for token 18" });
    expect(billingLink).toHaveAttribute("href", "#billing");
    fireEvent.click(billingLink);
    expect(props.onOpenBillingWorkItem).toHaveBeenCalledWith("department-1", expect.any(String), {
      tokenNumber: 18, checkedInAtUtc: "2026-12-06T04:00:00Z"
    });
    expect(within(worklist).getByText(/2 visits awaiting invoice/)).toBeInTheDocument();
    expect(pendingInvoices).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      "department-1", expect.any(String), 1, 5
    );
    for (const privateValue of ["patient-secret-id", "patientId", "queueEntryId", "provider-secret-id", "MRN-001"]) {
      expect(within(worklist).queryByText(privateValue)).not.toBeInTheDocument();
    }
  });

  it("does not load or show invoice follow-ups for a read-only billing membership", async () => {
    render(<HospitalOverview {...props} canManageBilling={false} />);
    await waitFor(() => expect(queue).toHaveBeenCalled());
    expect(pendingInvoices).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "Visits awaiting invoice" })).not.toBeInTheDocument();
  });

  it("shows a separate status-only appointment preview for the signed-in clinician's linked staff profile", async () => {
    currentStaffContext.mockResolvedValue({
      staffProfileId: "staff-self",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: "department-1",
        effectiveFrom: "2026-01-01",
        effectiveTo: null
      }]
    });
    appointments.mockImplementation((_baseUrl, _accessToken, _tenantId, _hospitalId, _departmentId, _fromDate, _toDate, _status, providerStaffId) =>
      Promise.resolve(providerStaffId === "staff-self"
        ? {
            items: [{
              id: "my-appointment-id",
              hospitalId: "hospital-1",
              departmentId: "department-1",
              patientId: "private-patient-id",
              providerStaffId: "staff-self",
              availabilitySessionId: "private-session-id",
              slotStartsAtUtc: "2026-12-04T03:00:00Z",
              slotEndsAtUtc: "2026-12-04T03:30:00Z",
              status: "Booked",
              reason: "private reason",
              createdAtUtc: "2026-12-03T00:00:00Z",
              rescheduledFromAppointmentId: null,
              timeZoneId: "Asia/Kolkata"
            }],
            page: 1, pageSize: 25, totalCount: 1, totalPages: 1
          }
        : { items: [], page: 1, pageSize: 25, totalCount: 14, totalPages: 1 }));
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "My appointments" });
    expect(within(worklist).getByText("Booked")).toBeInTheDocument();
    expect(within(worklist).getByText("8:30 am")).toBeInTheDocument();
    expect(within(worklist).getByText(/1 total/)).toBeInTheDocument();
    expect(currentStaffContext).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId);
    expect(appointments).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, "staff-self"
    );
    for (const privateValue of ["private-patient-id", "my-appointment-id", "private-session-id", "private reason", "staff-self"]) {
      expect(within(worklist).queryByText(privateValue)).not.toBeInTheDocument();
    }
  });

  it("uses a hospital-wide staff assignment for the selected department", async () => {
    currentStaffContext.mockResolvedValue({
      staffProfileId: "staff-self",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: null,
        effectiveFrom: "2026-01-01",
        effectiveTo: null
      }]
    });
    appointments.mockResolvedValue({
      items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0
    });
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "My appointments" });
    expect(await within(worklist).findByText(/No appointments are assigned to you/)).toBeInTheDocument();
    expect(appointments).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, "staff-self"
    );
  });

  it("does not query provider appointments when the linked staff assignment is outside the selected department", async () => {
    currentStaffContext.mockResolvedValue({
      staffProfileId: "staff-self",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: "department-2",
        effectiveFrom: "2026-01-01",
        effectiveTo: null
      }]
    });
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "My appointments" });
    expect(await within(worklist).findByText(/No active staff assignment matches/)).toBeInTheDocument();
    expect(appointments).toHaveBeenCalledTimes(1);
    expect(appointments).not.toHaveBeenCalledWith(
      expect.anything(), expect.anything(), expect.anything(), expect.anything(),
      expect.anything(), expect.anything(), expect.anything(), expect.anything(), "staff-self"
    );
  });

  it("does not query provider appointments when the staff assignment is not yet effective on the selected business date", async () => {
    currentStaffContext.mockResolvedValue({
      staffProfileId: "staff-self",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: "department-1",
        effectiveFrom: "2027-01-01",
        effectiveTo: null
      }]
    });
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "My appointments" });
    expect(await within(worklist).findByText(/No active staff assignment matches/)).toBeInTheDocument();
    expect(appointments).toHaveBeenCalledTimes(1);
    expect(appointments).not.toHaveBeenCalledWith(
      expect.anything(), expect.anything(), expect.anything(), expect.anything(),
      expect.anything(), expect.anything(), expect.anything(), expect.anything(), "staff-self"
    );
  });

  it("does not call the self staff-context endpoint without clinical workspace access", () => {
    render(<HospitalOverview {...props} canReadClinical={false} />);
    expect(currentStaffContext).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "My appointments" })).not.toBeInTheDocument();
  });

  it("explains missing staff identity linkage without showing other staff information", async () => {
    currentStaffContext.mockRejectedValue(new ApiError(404));
    render(<HospitalOverview {...props} />);

    const worklist = await screen.findByRole("region", { name: "My appointments" });
    expect(await within(worklist).findByText(/Your staff profile is not linked to this account yet/)).toBeInTheDocument();
    expect(within(worklist).queryByText("staff-self")).not.toBeInTheDocument();
  });

  it("does not render department activity without appointment or queue read access", () => {
    render(<HospitalOverview
      {...props}
      canReadAppointments={false}
      canReadQueue={false}
      canReadCollection={true}
    />);
    expect(screen.queryByRole("region", { name: "Department activity" })).not.toBeInTheDocument();
    expect(appointments).not.toHaveBeenCalled();
    expect(queue).not.toHaveBeenCalled();
  });

  it("resets the default business date when the selected hospital timezone changes", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-03T00:30:00.000Z"));
    try {
      const { rerender } = render(<HospitalOverview {...props} />);
      const businessDate = screen.getByLabelText("Business date");
      expect(businessDate).toHaveValue("2026-12-03");

      fireEvent.change(businessDate, { target: { value: "2026-11-30" } });
      expect(businessDate).toHaveValue("2026-11-30");

      rerender(<HospitalOverview
        {...props}
        hospitalId="hospital-2"
        timeZoneId="America/Los_Angeles"
      />);
      expect(businessDate).toHaveValue("2026-12-02");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not use the browser-local calendar date for a hospital business date", () => {
    const instant = new Date("2026-12-03T00:30:00.000Z");
    expect(getBusinessDate(instant, "Asia/Kolkata")).toBe("2026-12-03");
    expect(getBusinessDate(instant, "America/Los_Angeles")).toBe("2026-12-02");
    expect(getBusinessDate(instant, "UTC")).toBe("2026-12-03");
  });

});
