import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addStaffAssignment, createStaffProfile, endStaffAssignment, listStaffProfiles, setStaffProfileActive
} from "../../api/heapcare";
import { StaffManagement } from "./StaffManagement";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("API error"); } },
  addStaffAssignment: vi.fn(),
  createStaffProfile: vi.fn(),
  endStaffAssignment: vi.fn(),
  listStaffProfiles: vi.fn(),
  setStaffProfileActive: vi.fn(),
  updateStaffProfile: vi.fn(),
  listTenantMemberships: vi.fn(),
  listClinicianIdentityLinks: vi.fn(),
  requestClinicianIdentityLink: vi.fn(),
  reviewClinicianIdentityLink: vi.fn(),
  listProfessionalCredentialEvidence: vi.fn(),
  registerProfessionalCredentialEvidence: vi.fn(),
  reviewProfessionalCredentialEvidence: vi.fn(),
  revokeProfessionalCredentialEvidence: vi.fn(),
  listClinicalPrivileges: vi.fn(),
  requestClinicalPrivilege: vi.fn(),
  reviewClinicalPrivilege: vi.fn()
}));

const addAssignment = vi.mocked(addStaffAssignment);
const endAssignment = vi.mocked(endStaffAssignment);
const list = vi.mocked(listStaffProfiles);
const create = vi.mocked(createStaffProfile);
const setActive = vi.mocked(setStaffProfileActive);
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "Akola General Hospital",
  departments: [{ id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" }],
  departmentsLoading: false,
  canRead: true,
  canManage: true,
  permissions: ["staff.read", "staff.manage"],
  canReadAccounts: true,
  onBusyChange: vi.fn(),
  onDirectoryChanged: vi.fn()
};
const profile = {
  id: "staff-1", staffCode: "DOC-01", givenName: "Asha", middleName: null, familyName: "Patil",
  providerDesignation: "Consultant", isActive: true, createdAtUtc: "", updatedAtUtc: "",
  assignments: [{ id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1", effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true }]
};
const page = { items: [profile], page: 1, pageSize: 100, totalCount: 1, totalPages: 1 };

describe("staff management workspace", () => {
  beforeEach(() => { vi.resetAllMocks(); list.mockResolvedValue(page); });

  it("shows hospital-scoped staff assignments and requires confirmation before deactivation", async () => {
    setActive.mockResolvedValue({ ...profile, isActive: false, assignments: [] });
    render(<StaffManagement {...props} />);
    expect(await screen.findByText("Asha Patil")).toBeInTheDocument();
    expect(screen.getByText("Medicine")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm deactivation" }));
    await waitFor(() => expect(setActive).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, "staff-1", false
    ));
    expect(await screen.findByText(/Open-ended active assignments were ended/)).toBeInTheDocument();
  });

  it("creates a staff profile with an initial department assignment", async () => {
    create.mockResolvedValue(profile);
    render(<StaffManagement {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "New staff profile" }));
    fireEvent.change(screen.getByLabelText("Staff code *"), { target: { value: "DOC-02" } });
    fireEvent.change(screen.getByLabelText("Given name *"), { target: { value: "Ravi" } });
    fireEvent.change(screen.getByLabelText("Initial department assignment"), { target: { value: "department-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Create staff profile" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId,
      expect.objectContaining({
        staffCode: "DOC-02", givenName: "Ravi", hospitalId: "hospital-1",
        departmentId: "department-1", effectiveFrom: expect.any(String)
      })
    ));
    expect(await screen.findByText("Staff profile created and assigned to the selected hospital.")).toBeInTheDocument();
    expect(props.onDirectoryChanged).toHaveBeenCalledTimes(1);
  });

  it("does not show a missing-Department hint while the list is loading", async () => {
    render(<StaffManagement {...props} departments={[]} departmentsLoading />);
    const action = await screen.findByRole("button", { name: "Add department assignment" });
    expect(action).toBeDisabled();
    expect(screen.queryByText(/No departments are available for this hospital/)).not.toBeInTheDocument();
  });

  it("explains when department assignment cannot be started because no departments exist", async () => {
    render(<StaffManagement {...props} departments={[]} />);

    const action = await screen.findByRole("button", { name: "Add department assignment" });
    expect(action).toBeDisabled();
    expect(action).toHaveAttribute("aria-describedby", "staff-assignment-prerequisite-staff-1");
    expect(screen.getByText("No departments are available for this hospital. Ask a facility administrator to configure a department before assigning this staff member.")).toBeInTheDocument();
  });

  it("adds a department assignment with an effective date", async () => {
    addAssignment.mockResolvedValue({
      id: "assignment-2", hospitalId: "hospital-1", departmentId: "department-1",
      effectiveFrom: "2026-04-01", effectiveTo: null, isActive: true
    });
    render(<StaffManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "Add department assignment" }));
    fireEvent.change(screen.getByLabelText("Department"), { target: { value: "department-1" } });
    fireEvent.change(screen.getByLabelText("Effective from"), { target: { value: "2026-04-01" } });
    fireEvent.click(screen.getByRole("button", { name: "Add assignment" }));

    await waitFor(() => expect(addAssignment).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, "staff-1",
      { hospitalId: "hospital-1", departmentId: "department-1", effectiveFrom: "2026-04-01" }
    ));
    expect(await screen.findByText("Department assignment added.")).toBeInTheDocument();
    expect(props.onDirectoryChanged).toHaveBeenCalledTimes(1);
  });

  it("ends an active assignment using an explicit effective date", async () => {
    endAssignment.mockResolvedValue({
      id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1",
      effectiveFrom: "2026-01-01", effectiveTo: "2026-08-31", isActive: false
    });
    render(<StaffManagement {...props} />);

    fireEvent.click(await screen.findByRole("button", { name: "End assignment" }));
    fireEvent.change(screen.getByLabelText("Assignment end date"), { target: { value: "2026-08-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm end assignment" }));

    await waitFor(() => expect(endAssignment).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, "staff-1", "assignment-1",
      "2026-08-31"
    ));
    expect(await screen.findByText("Staff assignment ended.")).toBeInTheDocument();
    expect(props.onDirectoryChanged).toHaveBeenCalledTimes(1);
  });

  it("guides a staff manager to create the first profile when the hospital directory is empty", async () => {
    list.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    render(<StaffManagement {...props} />);

    expect(await screen.findByText("No staff profiles are registered for Akola General Hospital yet. Create a profile when a staff record is needed.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New staff profile" })).toBeInTheDocument();
  });

  it("does not tell a read-only user to create a profile when the hospital directory is empty", async () => {
    list.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    render(<StaffManagement {...props} canManage={false} />);

    expect(await screen.findByText("No staff profiles are available for Akola General Hospital yet. Ask a staff administrator to create a profile or confirm your hospital access.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New staff profile" })).not.toBeInTheDocument();
  });

  it("describes a filtered no-match as a search result rather than an empty hospital directory", async () => {
    list
      .mockResolvedValueOnce(page)
      .mockResolvedValueOnce({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    render(<StaffManagement {...props} />);

    expect(await screen.findByText("Asha Patil")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search staff"), { target: { value: "Unknown Provider" } });
    fireEvent.click(screen.getByRole("button", { name: "Search directory" }));

    expect(await screen.findByText('No staff profiles match "Unknown Provider" in Akola General Hospital. Clear or adjust the search to see other records.')).toBeInTheDocument();
    expect(screen.queryByText(/No staff profiles are registered for Akola General Hospital yet/)).not.toBeInTheDocument();
  });

  it("loads later staff directory pages and keeps earlier hospital matches visible", async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      ...profile,
      id: `staff-page-1-${index}`,
      staffCode: `OTHER-${String(index).padStart(3, "0")}`,
      givenName: `Other${index}`,
      assignments: [{ ...profile.assignments[0], hospitalId: "other-hospital" }]
    }));
    const secondHospitalProfile = {
      ...profile,
      id: "staff-page-2",
      staffCode: "DOC-02",
      givenName: "Ravi",
      assignments: [{ ...profile.assignments[0], id: "assignment-page-2" }]
    };
    list
      .mockResolvedValueOnce({ items: firstPage, page: 1, pageSize: 100, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ items: [secondHospitalProfile], page: 2, pageSize: 100, totalCount: 101, totalPages: 2 });

    render(<StaffManagement {...props} />);

    expect(await screen.findByText("Page 1 of 2 · 101 authorized directory records")).toBeInTheDocument();
    expect(screen.getByText("No profiles for Akola General Hospital appear on the loaded page. Load more authorized directory records to continue checking this hospital.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more staff profiles" }));

    expect(await screen.findByText("Ravi Patil")).toBeInTheDocument();
    expect(screen.queryByText("Page 2 of 2 · 101 authorized directory records")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more staff profiles" })).not.toBeInTheDocument();
    expect(list).toHaveBeenNthCalledWith(2, props.baseUrl, props.accessToken, props.tenantId, undefined, 2);
  });

  it("keeps staff records readable but hides management controls without staff.manage", async () => {
    render(<StaffManagement {...props} canManage={false} />);

    expect(await screen.findByText("Asha Patil")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New staff profile" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit profile" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Deactivate" })).not.toBeInTheDocument();
    expect(list).toHaveBeenCalledWith(props.baseUrl, props.accessToken, props.tenantId, undefined, 1);
  });
});
