import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createBed,
  createHospital,
  deleteWard,
  listBeds,
  listFacilitySites,
  listRooms,
  listWards
} from "../../api/heapcare";
import type { Bed, Department, Hospital, Room, UserTenantRoleAssignment, Ward } from "../../api/heapcare";
import { FacilityManagement } from "./FacilityManagement";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) {
      super("Facility API request failed.");
    }
  },
  createBed: vi.fn(),
  createDepartment: vi.fn(),
  createFacilitySite: vi.fn(),
  linkFacilitySiteCareFacility: vi.fn(),
  listFacilitySites: vi.fn(),
  updateFacilitySite: vi.fn(),
  createHospital: vi.fn(),
  createRoom: vi.fn(),
  createWard: vi.fn(),
  deleteBed: vi.fn(),
  deleteDepartment: vi.fn(),
  deleteHospital: vi.fn(),
  deleteRoom: vi.fn(),
  deleteWard: vi.fn(),
  listBeds: vi.fn(),
  listRooms: vi.fn(),
  listWards: vi.fn(),
  updateBed: vi.fn(),
  updateDepartment: vi.fn(),
  updateHospital: vi.fn(),
  updateRoom: vi.fn(),
  updateWard: vi.fn()
}));

const hospital: Hospital = { id: "hospital-1", name: "City Hospital", code: "CITY" };
const department: Department = { id: "department-1", hospitalId: hospital.id, name: "Medicine", code: "MED" };
const ward: Ward = { id: "ward-1", departmentId: department.id, name: "General Ward" };
const room: Room = { id: "room-1", wardId: ward.id, name: "Room 101" };
const bed: Bed = { id: "bed-1", roomId: room.id, number: "B-101", isActive: true };
const page = <T,>(items: T[], currentPage = 1, totalCount = items.length) => ({
  items, page: currentPage, pageSize: 100, totalCount, totalPages: totalCount ? Math.ceil(totalCount / 100) : 0
});

const baseProps = {
  baseUrl: "https://api.example.test",
  accessToken: "test-token",
  tenantId: "tenant-1",
  hospital,
  departments: [department],
  departmentsLoading: false,
  onRefreshHospitals: vi.fn().mockResolvedValue(undefined),
  onRefreshDepartments: vi.fn().mockResolvedValue(undefined),
  onBusyChange: vi.fn()
};

describe("FacilityManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listWards).mockResolvedValue(page([]));
    vi.mocked(listRooms).mockResolvedValue(page([]));
    vi.mocked(listBeds).mockResolvedValue(page([]));
    vi.mocked(listFacilitySites).mockResolvedValue(page([]));
    vi.mocked(createHospital).mockResolvedValue({ id: "hospital-2", name: "North Hospital", code: null });
    vi.mocked(createBed).mockResolvedValue(bed);
  });

  it("shows the tenant site registry only when facility.read and Tenant scope share one active assignment", async () => {
    const tenantAssignment: UserTenantRoleAssignment = {
      assignmentId: "tenant-facility-reader",
      roleId: "role-tenant-admin",
      roleCode: "TenantAdmin",
      status: "Active",
      effectiveFromUtc: "2026-12-01T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: [{ scopeType: "Tenant", hospitalId: null, departmentId: null }],
      permissions: ["facility.read", "facility.write"]
    };
    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Tenant", hospitalId: null, departmentId: null }]}
        roleAssignments={[tenantAssignment]}
      />
    );

    expect(await screen.findByRole("heading", { name: "Physical sites and branches" })).toBeInTheDocument();
    expect(listFacilitySites).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, 1, 100
    );
  });

  it("does not show the tenant site registry for Hospital-only facility assignments", () => {
    const hospitalAssignment: UserTenantRoleAssignment = {
      assignmentId: "hospital-facility-reader",
      roleId: "role-hospital-admin",
      roleCode: "HospitalAdmin",
      status: "Active",
      effectiveFromUtc: "2026-12-01T00:00:00Z",
      effectiveUntilUtc: null,
      scopes: [{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }],
      permissions: ["facility.read", "facility.write"]
    };
    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
        roleAssignments={[hospitalAssignment]}
      />
    );

    expect(screen.queryByRole("heading", { name: "Physical sites and branches" })).not.toBeInTheDocument();
    expect(listFacilitySites).not.toHaveBeenCalled();
  });

  it("does not expose mutation controls to a read-only facility membership", async () => {
    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    expect(screen.getByRole("heading", { name: "Facility hierarchy" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit hospital" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create department" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create ward" })).not.toBeInTheDocument();
    await screen.findByText("No wards are configured for this department.");
  });

  it("allows facility managers to write without exposing delete controls", async () => {
    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    await screen.findByText("No wards are configured for this department.");
    expect(screen.getByRole("button", { name: "Edit hospital" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create department" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete hospital" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete department" })).not.toBeInTheDocument();
  });

  it("allows a tenant-wide facility administrator to create a hospital", async () => {
    const onRefreshHospitals = vi.fn().mockResolvedValue(undefined);
    render(
      <FacilityManagement
        {...baseProps}
        hospital={undefined}
        departments={[]}
        onRefreshHospitals={onRefreshHospitals}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Tenant", hospitalId: null, departmentId: null }]}
      />
    );

    fireEvent.change(screen.getByLabelText("Hospital name *"), { target: { value: "North Hospital" } });
    fireEvent.click(screen.getByRole("button", { name: "Create hospital" }));

    await waitFor(() => expect(createHospital).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", "North Hospital", null
    ));
    expect(onRefreshHospitals).toHaveBeenCalledWith("hospital-2");
  });

  it("guides first-time setup without implying that every department needs wards, rooms or beds", async () => {
    vi.mocked(listWards).mockResolvedValue(page([]));

    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    const guide = screen.getByRole("region", { name: "Build the hospital structure" });
    expect(within(guide).getByRole("listitem", {
      name: /Step 1: Hospital\. Selected\./
    })).toBeInTheDocument();
    expect(await within(guide).findByRole("listitem", {
      name: /Step 2: Department\. Selected\./
    })).toBeInTheDocument();
    expect(await within(guide).findByRole("listitem", {
      name: /Step 3: Ward\. Optional\./
    })).toHaveTextContent(/only when this department uses ward-based locations/);
    expect(within(guide).getByRole("listitem", {
      name: /Step 4: Room\. Waiting\./
    })).toHaveTextContent(/Choose a ward first/);
    expect(within(guide).getByRole("listitem", {
      name: /Step 5: Bed records\. Waiting\./
    })).toHaveTextContent(/Choose a room first/);
    expect(within(guide).getByText(/Bed records are inventory identifiers only/)).toBeInTheDocument();
    expect(within(guide).queryByText(/available beds/i)).not.toBeInTheDocument();
  });

  it("explains when no departments are visible without claiming the hospital has none", () => {
    render(
      <FacilityManagement
        {...baseProps}
        departments={[]}
        permissions={["facility.read"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    const guide = screen.getByRole("region", { name: "Build the hospital structure" });
    expect(within(guide).getByRole("listitem", {
      name: /Step 2: Department\. Waiting\./
    })).toHaveTextContent(/No departments are visible in this scope/);
    expect(within(guide).getByRole("listitem", {
      name: /Step 3: Ward\. Waiting\./
    })).toHaveTextContent(/Choose a department first/);
  });

  it("clears the previous room's bed records while the newly selected room is loading", async () => {
    const secondRoom: Room = { id: "room-2", wardId: ward.id, name: "Room 102" };
    const secondBed: Bed = { id: "bed-2", roomId: secondRoom.id, number: "B-102", isActive: true };
    let resolveSecondRoomBeds: ((value: ReturnType<typeof page<Bed>>) => void) | undefined;

    vi.mocked(listWards).mockResolvedValue(page([ward]));
    vi.mocked(listRooms).mockResolvedValue(page([room, secondRoom]));
    vi.mocked(listBeds)
      .mockResolvedValueOnce(page([bed]))
      .mockImplementationOnce(() => new Promise(resolve => { resolveSecondRoomBeds = resolve; }));

    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    const roomSelect = await screen.findByLabelText("Select room");
    await screen.findByRole("option", { name: "Room 101" });
    fireEvent.change(roomSelect, { target: { value: room.id } });
    expect(await screen.findByText("B-101")).toBeInTheDocument();

    fireEvent.change(roomSelect, { target: { value: secondRoom.id } });
    expect(await screen.findByText("Loading beds…")).toBeInTheDocument();
    expect(screen.queryByText("B-101")).not.toBeInTheDocument();

    resolveSecondRoomBeds?.(page([secondBed]));
    expect(await screen.findByText("B-102")).toBeInTheDocument();
  });

  it("refreshes the ward collection and remaining count after deleting an item from page two", async () => {
    const firstWards: Ward[] = Array.from({ length: 100 }, (_, index) => ({
      id: `ward-delete-page-one-${index+1}`,
      departmentId: department.id,
      name: `Ward ${index+1}`
    }));
    vi.mocked(listWards)
      .mockResolvedValueOnce(page(firstWards,1,101))
      .mockResolvedValueOnce(page([ward],2,101))
      .mockResolvedValueOnce(page(firstWards,1,100));
    vi.mocked(deleteWard).mockResolvedValue(undefined);

    const { container } = render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write", "facility.delete"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    fireEvent.click(await screen.findByRole("button", { name: "Load more wards" }));
    await screen.findByRole("option", { name: "General Ward" });
    fireEvent.change(screen.getByLabelText("Select ward"), { target: { value: ward.id } });

    const wardSection = container.querySelectorAll(".facility-level")[1] as HTMLElement;
    fireEvent.click(within(wardSection).getByRole("button", { name: "Delete" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));

    await waitFor(() => expect(deleteWard).toHaveBeenCalledWith(
      baseProps.baseUrl,baseProps.accessToken,baseProps.tenantId,department.id,ward.id
    ));
    expect(await within(wardSection).findByText("100")).toBeInTheDocument();
    expect(within(wardSection).queryByRole("button", { name: "Load more wards" })).not.toBeInTheDocument();
    expect(listWards).toHaveBeenLastCalledWith(
      baseProps.baseUrl,baseProps.accessToken,baseProps.tenantId,department.id,1,100
    );
  });

  it("loads more than one API page for wards, rooms and bed records", async () => {
    const firstWards: Ward[] = Array.from({ length: 100 }, (_, index) => ({
      id: `ward-page-one-${index+1}`,
      departmentId: department.id,
      name: `Ward ${index+1}`
    }));
    const firstRooms: Room[] = Array.from({ length: 100 }, (_, index) => ({
      id: `room-page-one-${index+1}`,
      wardId: ward.id,
      name: `Room ${index+1}`
    }));
    const firstBeds: Bed[] = Array.from({ length: 100 }, (_, index) => ({
      id: `bed-page-one-${index+1}`,
      roomId: room.id,
      number: `B-${String(index+1).padStart(3,"0")}`,
      isActive: true
    }));
    vi.mocked(listWards)
      .mockResolvedValueOnce(page(firstWards,1,101))
      .mockResolvedValueOnce(page([ward],2,101));
    vi.mocked(listRooms)
      .mockResolvedValueOnce(page(firstRooms,1,101))
      .mockResolvedValueOnce(page([room],2,101));
    vi.mocked(listBeds)
      .mockResolvedValueOnce(page(firstBeds,1,101))
      .mockResolvedValueOnce(page([bed],2,101));

    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    fireEvent.click(await screen.findByRole("button", { name: "Load more wards" }));
    expect(await screen.findByRole("option", { name: "General Ward" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Select ward"), { target: { value: ward.id } });

    fireEvent.click(await screen.findByRole("button", { name: "Load more rooms" }));
    expect(await screen.findByRole("option", { name: "Room 101" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Select room"), { target: { value: room.id } });

    fireEvent.click(await screen.findByRole("button", { name: "Load more beds" }));
    expect(await screen.findByText("B-101")).toBeInTheDocument();

    expect(vi.mocked(listWards)).toHaveBeenNthCalledWith(2,
      baseProps.baseUrl,baseProps.accessToken,baseProps.tenantId,department.id,2,100
    );
    expect(vi.mocked(listRooms)).toHaveBeenNthCalledWith(2,
      baseProps.baseUrl,baseProps.accessToken,baseProps.tenantId,ward.id,2,100
    );
    expect(vi.mocked(listBeds)).toHaveBeenNthCalledWith(2,
      baseProps.baseUrl,baseProps.accessToken,baseProps.tenantId,room.id,2,100
    );
  });

  it("loads the hierarchy by parent and creates a bed only when write permission exists", async () => {
    vi.mocked(listWards).mockResolvedValue(page([ward]));
    vi.mocked(listRooms).mockResolvedValue(page([room]));
    vi.mocked(listBeds).mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([bed]));

    render(
      <FacilityManagement
        {...baseProps}
        permissions={["facility.read", "facility.write"]}
        scopes={[{ scopeType: "Hospital", hospitalId: hospital.id, departmentId: null }]}
      />
    );

    await screen.findByRole("option", { name: "General Ward" });
    await screen.findByRole("option", { name: "Room 101" });
    const bedInput = await screen.findByLabelText("Add bed");
    fireEvent.change(bedInput, { target: { value: "B-101" } });
    fireEvent.click(screen.getByRole("button", { name: "Create bed" }));

    await waitFor(() => expect(createBed).toHaveBeenCalledWith(
      "https://api.example.test", "test-token", "tenant-1", room.id, { number: "B-101", isActive: true }
    ));
    expect(await screen.findByText("B-101")).toBeInTheDocument();
  });
});
