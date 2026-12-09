import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  getCurrentUserStaffContext,
  listAppointments,
  type Appointment
} from "../../api/heapcare";
import { MyAppointmentsPreview } from "./MyAppointmentsPreview";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    getCurrentUserStaffContext: vi.fn(),
    listAppointments: vi.fn()
  };
});

const staffContextMock = vi.mocked(getCurrentUserStaffContext);
const appointmentsMock = vi.mocked(listAppointments);

const appointment: Appointment = {
  id: "appointment-1",
  hospitalId: "hospital-1",
  departmentId: "department-1",
  patientId: "private-patient-id",
  providerStaffId: "staff-profile-1",
  availabilitySessionId: "session-1",
  slotStartsAtUtc: "2026-12-04T04:30:00Z",
  slotEndsAtUtc: "2026-12-04T05:00:00Z",
  status: "Booked",
  reason: null,
  createdAtUtc: "2026-12-01T09:00:00Z",
  rescheduledFromAppointmentId: null,
  timeZoneId: "Asia/Kolkata"
};

const defaultProps = {
  baseUrl: "https://api.example.test",
  accessToken: "synthetic-token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  departmentId: "department-1",
  departmentName: "Medicine",
  businessDate: "2026-12-04",
  timeZoneId: "Asia/Kolkata",
  isActive: true
};

function renderPreview(values: Partial<typeof defaultProps> = {}) {
  return render(<MemoryRouter><MyAppointmentsPreview {...defaultProps} {...values} /></MemoryRouter>);
}

describe("MyAppointmentsPreview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    staffContextMock.mockResolvedValue({
      staffProfileId: "staff-profile-1",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: "department-1",
        effectiveFrom: "2026-01-01",
        effectiveTo: null
      }]
    });
    appointmentsMock.mockResolvedValue({
      items: [appointment],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
  });

  it("loads only the signed-in staff member's appointments for the effective department assignment", async () => {
    renderPreview();

    expect(await screen.findByText(/10:00/)).toBeInTheDocument();
    expect(screen.getByText("Booked")).toBeInTheDocument();
    await waitFor(() => expect(appointmentsMock).toHaveBeenCalledWith(
      defaultProps.baseUrl,
      defaultProps.accessToken,
      defaultProps.tenantId,
      defaultProps.hospitalId,
      defaultProps.departmentId,
      defaultProps.businessDate,
      defaultProps.businessDate,
      "Booked",
      "staff-profile-1"
    ));
    expect(staffContextMock).toHaveBeenCalledWith(
      defaultProps.baseUrl,
      defaultProps.accessToken,
      defaultProps.tenantId
    );
    expect(screen.queryByText(appointment.patientId)).not.toBeInTheDocument();
    expect(screen.getByText(/Only appointments linked to your staff profile and an active assignment are included/)).toBeInTheDocument();
    expect(screen.getByText(/separate from the full department worklist/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 assigned appointment(s).");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("region", { name: "My booked appointments" })).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText(/Patient names and identifiers are not shown/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open appointment schedule" })).toHaveAttribute("href", "/appointment-management#appointment-management");
  });

  it("marks the personal appointment preview busy while the staff-linked list loads", async () => {
    let resolveAppointments: ((value: Awaited<ReturnType<typeof listAppointments>>) => void) | undefined;
    appointmentsMock.mockReturnValueOnce(new Promise(resolve => { resolveAppointments = resolve; }));

    renderPreview();

    expect(await screen.findByText("Loading your assigned appointments…")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "My booked appointments" })).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(appointmentsMock).toHaveBeenCalledTimes(1));

    resolveAppointments?.({
      items: [appointment],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 assigned appointment(s)."));
    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 1 assigned appointment(s).");
    expect(screen.getByRole("region", { name: "My booked appointments" })).toHaveAttribute("aria-busy", "false");
  });

  it("does not query appointments when the staff member has no effective assignment in scope", async () => {
    staffContextMock.mockResolvedValue({
      staffProfileId: "staff-profile-1",
      assignments: [{
        hospitalId: "hospital-1",
        departmentId: "department-2",
        effectiveFrom: "2026-01-01",
        effectiveTo: null
      }]
    });

    renderPreview();

    expect(await screen.findByText(/No active staff assignment matches/)).toBeInTheDocument();
    expect(appointmentsMock).not.toHaveBeenCalled();
  });

  it("explains when the signed-in account has no linked staff profile", async () => {
    staffContextMock.mockRejectedValue(new ApiError(404));

    renderPreview();

    expect(await screen.findByRole("alert")).toHaveTextContent(/staff profile is not linked/);
    expect(appointmentsMock).not.toHaveBeenCalled();
  });

  it("allows a transient assigned-appointment request failure to be retried", async () => {
    appointmentsMock
      .mockRejectedValueOnce(new Error("Temporary network failure."))
      .mockResolvedValueOnce({
        items: [appointment],
        page: 1,
        pageSize: 25,
        totalCount: 1,
        totalPages: 1
      });

    renderPreview();

    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary network failure.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/10:00/)).toBeInTheDocument();
    await waitFor(() => expect(appointmentsMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("does not offer retry for an explicit appointment authorization denial", async () => {
    appointmentsMock.mockRejectedValueOnce(new ApiError(403));

    renderPreview();

    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot read assigned appointments/);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
  it("distinguishes an empty schedule from a loading schedule", async () => {
    appointmentsMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0
    });

    renderPreview();

    expect(await screen.findByText(/No booked appointments are assigned to you/)).toBeInTheDocument();
    expect(screen.queryByText("Loading your assigned appointments…")).not.toBeInTheDocument();
  });

  it("does not make staff or appointment requests while the clinical workspace is inactive", () => {
    renderPreview({ isActive: false });

    expect(staffContextMock).not.toHaveBeenCalled();
    expect(appointmentsMock).not.toHaveBeenCalled();
  });
});
