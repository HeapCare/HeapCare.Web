import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError, cancelAppointment, createAvailabilitySession, getAppointmentSlots, listAppointments, listAvailabilitySessions, listStaffProfiles
} from "../../api/heapcare";
import type { AppointmentSlot, AvailabilitySession } from "../../api/heapcare";
import { AppointmentManagement } from "./AppointmentManagement";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("API error"); } },
  cancelAppointment: vi.fn(),
  createAvailabilitySession: vi.fn(),
  getAppointmentSlots: vi.fn(),
  listAppointments: vi.fn(),
  listAvailabilitySessions: vi.fn(),
  listStaffProfiles: vi.fn(),
  rescheduleAppointment: vi.fn()
}));

const list = vi.mocked(listAppointments);
const cancel = vi.mocked(cancelAppointment);
const createAvailability = vi.mocked(createAvailabilitySession);
const listStaff = vi.mocked(listStaffProfiles);
const listAvailability = vi.mocked(listAvailabilitySessions);
const getSlots = vi.mocked(getAppointmentSlots);

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function availabilityPage(items: AvailabilitySession[]) {
  return { items, page: 1, pageSize: 50, totalCount: items.length, totalPages: 1 };
}

const rescheduleSession = {
  id: "session-1", hospitalId: "hospital-1", departmentId: "department-1",
  providerStaffId: "provider-1", providerName: "Asha Patil", providerDesignation: "Consultant",
  localDate: "2026-12-10", startsAtUtc: "2026-12-10T03:30:00Z", endsAtUtc: "2026-12-10T07:30:00Z",
  slotDurationMinutes: 30, timeZoneId: "Asia/Kolkata", createdAtUtc: ""
};

const departments = [{ id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" }];
const baseProps = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalTimeZoneId: "Asia/Kolkata",
  departments,
  departmentsLoading: false,
  preferredDepartmentId: "",
  isActive: false,
  canRead: true,
  canManage: true,
  canReadStaff: false,
  canPublishAvailability: false,
  onBusyChange: vi.fn(),
  onDepartmentChange: vi.fn()
};
const page = {
  items: [{
    id: "appointment-1", hospitalId: "hospital-1", departmentId: "department-1",
    patientId: "patient-1", providerStaffId: "provider-1", availabilitySessionId: "session-1",
    slotStartsAtUtc: "2026-12-10T03:30:00Z", slotEndsAtUtc: "2026-12-10T04:00:00Z",
    status: "Booked", reason: "Consultation", createdAtUtc: "2026-11-26T00:00:00Z",
    rescheduledFromAppointmentId: null
  }],
  page: 1, pageSize: 25, totalCount: 1, totalPages: 1
};

describe("appointment management workspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    list.mockResolvedValue(page);
    listAvailability.mockResolvedValue({ items: [rescheduleSession], page: 1, pageSize: 50, totalCount: 1, totalPages: 1 });
  });

  it("uses the hospital business date for publishing, list and reschedule defaults", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
    try {
      listStaff.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
      render(
        <AppointmentManagement
          {...baseProps}
          canPublishAvailability
          preferredDepartmentId="department-1"
        />
      );

      expect(screen.getByLabelText("Local date")).toHaveValue("2026-12-03");
      expect(screen.getByLabelText("From local date")).toHaveValue("2026-12-03");
      expect(screen.getByLabelText("To local date")).toHaveValue("2026-12-03");
      expect(screen.getByLabelText("Hospital time zone")).toHaveValue("Asia/Kolkata");
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the hospital business date as the minimum when rescheduling", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
    try {
      render(
        <AppointmentManagement
          {...baseProps}
          preferredDepartmentId="department-1"
        />
      );
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Load appointments" }));
        await Promise.resolve();
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
        await Promise.resolve();
      });
      expect(screen.getByLabelText("New local date")).toHaveAttribute("min", "2026-12-03");
      expect(screen.getByLabelText("New local date")).toHaveValue("2026-12-03");
    } finally {
      vi.useRealTimers();
    }
  });

  it("starts a reschedule on the current hospital business date rather than the historical availability date", async () => {
    listStaff.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
    try {
      render(
        <AppointmentManagement
          {...baseProps}
          canPublishAvailability
          preferredDepartmentId="department-1"
        />
      );
      fireEvent.change(screen.getByLabelText("Local date"), { target: { value: "2026-11-01" } });
      fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
      fireEvent.click(await screen.findByRole("button", { name: "Reschedule" }));

      const rescheduleDate = screen.getByLabelText("New local date");
      expect(rescheduleDate).toHaveValue("2026-12-03");
      expect(rescheduleDate).toHaveAttribute("min", "2026-12-03");
      await waitFor(() => expect(listAvailability).toHaveBeenCalledWith(
        baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
        "2026-12-03", "department-1"
      ));
    } finally {
      vi.useRealTimers();
    }
  });

  it("formats reschedule slots in the selected provider session timezone with an accessible label", async () => {
    const slot: AppointmentSlot = {
      startsAtUtc: "2026-12-10T03:30:00Z",
      endsAtUtc: "2026-12-10T03:45:00Z",
      isAvailable: true
    };
    getSlots.mockResolvedValue([slot]);

    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
    await waitFor(() => expect(screen.getByRole("option", { name: /Asha Patil/ })).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Provider session"), { target: { value: rescheduleSession.id } });

    const expectedTime = new Date(slot.startsAtUtc).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: rescheduleSession.timeZoneId
    });
    const availableSlot = await screen.findByRole("button", { name: expectedTime + ", Available" });
    expect(availableSlot).toBeEnabled();
    expect(availableSlot).toHaveTextContent(expectedTime);
  });

  it("keeps only the newest provider sessions when date lookups resolve out of order", async () => {
    const earlier = { ...rescheduleSession, id: "session-earlier", providerName: "Earlier Provider", localDate: "2026-12-03" };
    const later = { ...rescheduleSession, id: "session-later", providerName: "Later Provider", localDate: "2099-12-08" };
    const firstRequest = deferred<ReturnType<typeof availabilityPage>>();
    const secondRequest = deferred<ReturnType<typeof availabilityPage>>();
    listAvailability.mockImplementationOnce(() => firstRequest.promise).mockImplementationOnce(() => secondRequest.promise);

    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
    await waitFor(() => expect(listAvailability).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("New local date"), { target: { value: "2099-12-08" } });
    await waitFor(() => expect(listAvailability).toHaveBeenCalledTimes(2));

    await act(async () => {
      secondRequest.resolve(availabilityPage([later]));
      await secondRequest.promise;
    });
    expect(await screen.findByRole("option", { name: /Later Provider/ })).toBeInTheDocument();

    await act(async () => {
      firstRequest.resolve(availabilityPage([earlier]));
      await firstRequest.promise;
    });
    expect(screen.getByRole("option", { name: /Later Provider/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Earlier Provider/ })).not.toBeInTheDocument();
  });

  it("keeps only the newest slot result when provider-session lookups resolve out of order", async () => {
    const firstSession = { ...rescheduleSession, id: "session-first", providerName: "First Provider" };
    const secondSession = { ...rescheduleSession, id: "session-second", providerName: "Second Provider" };
    const firstRequest = deferred<AppointmentSlot[]>();
    const secondRequest = deferred<AppointmentSlot[]>();
    getSlots.mockImplementationOnce(() => firstRequest.promise).mockImplementationOnce(() => secondRequest.promise);
    listAvailability.mockResolvedValue(availabilityPage([firstSession, secondSession]));

    const firstSlot: AppointmentSlot = {
      startsAtUtc: "2099-12-08T03:30:00Z",
      endsAtUtc: "2099-12-08T03:45:00Z",
      isAvailable: true
    };
    const laterSlots: AppointmentSlot[] = [
      {
        startsAtUtc: "2099-12-08T05:00:00Z",
        endsAtUtc: "2099-12-08T05:15:00Z",
        isAvailable: true
      },
      {
        startsAtUtc: "2099-12-08T05:30:00Z",
        endsAtUtc: "2099-12-08T05:45:00Z",
        isAvailable: true
      }
    ];

    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reschedule" }));
    await waitFor(() => expect(screen.getByRole("option", { name: /First Provider/ })).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText("Provider session"), { target: { value: "session-first" } });
    await waitFor(() => expect(getSlots).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Provider session"), { target: { value: "session-second" } });
    await waitFor(() => expect(getSlots).toHaveBeenCalledTimes(2));

    await act(async () => {
      secondRequest.resolve(laterSlots);
      await secondRequest.promise;
    });
    const slotGroup = await screen.findByRole("group", { name: "Reschedule appointment slots" });
    expect(within(slotGroup).getAllByRole("button")).toHaveLength(2);

    await act(async () => {
      firstRequest.resolve([firstSlot]);
      await firstRequest.promise;
    });
    expect(screen.getByLabelText("Provider session")).toHaveValue("session-second");
    expect(within(slotGroup).getAllByRole("button")).toHaveLength(2);
  });

  it("distinguishes a successful empty appointment search from the initial search prompt", async () => {
    list.mockResolvedValue({ ...page, items: [], totalCount: 0, totalPages: 0 });

    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" />);

    expect(await screen.findByText("Select a department and an inclusive date range, then load appointments.")).toBeInTheDocument();
    const loadButton = screen.getByRole("button", { name: "Load appointments" });
    await waitFor(() => expect(loadButton).toBeEnabled());
    fireEvent.click(loadButton);

    expect(await screen.findByText(
      "No appointments match the selected filters. Adjust the date range or clear a filter and search again."
    )).toHaveAttribute("role", "status");
    expect(screen.queryByText("Select a department and an inclusive date range, then load appointments.")).not.toBeInTheDocument();
  });

  it("reloads appointments when the selected hospital changes but filters stay the same", async () => {
    const { rerender } = render(
      <AppointmentManagement {...baseProps} preferredDepartmentId="department-1" isActive />
    );
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));

    rerender(
      <AppointmentManagement
        {...baseProps}
        hospitalId="hospital-2"
        preferredDepartmentId="department-1"
        isActive
      />
    );

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(list).toHaveBeenLastCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, "hospital-2",
      "department-1", expect.any(String), expect.any(String), undefined, undefined, 1
    );
  });

  it("reloads appointments when the tenant changes but filters stay the same", async () => {
    const { rerender } = render(
      <AppointmentManagement {...baseProps} preferredDepartmentId="department-1" isActive />
    );
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));

    rerender(
      <AppointmentManagement
        {...baseProps}
        tenantId="tenant-2"
        preferredDepartmentId="department-1"
        isActive
      />
    );

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(list).toHaveBeenLastCalledWith(
      baseProps.baseUrl, baseProps.accessToken, "tenant-2", baseProps.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, undefined, 1
    );
  });

  it("lists appointments for the selected department and supports confirmed cancellation", async () => {
    const cancelledAppointment = { ...page.items[0], status: "Cancelled" };
    const onAppointmentUpdated = vi.fn();
    cancel.mockResolvedValue(cancelledAppointment);
    render(<AppointmentManagement {...baseProps} onAppointmentUpdated={onAppointmentUpdated} />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, undefined, 1
    );
    const cancelButton = screen.getByRole("button", { name: "Cancel appointment" });
    expect(cancelButton).toHaveClass("danger-action");
    fireEvent.click(cancelButton);
    fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    await waitFor(() => expect(cancel).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId, "appointment-1"
    ));
    expect(await screen.findByText("Appointment cancelled.")).toBeInTheDocument();
    expect(onAppointmentUpdated).toHaveBeenCalledWith(cancelledAppointment);
  });

  it("does not report a missing Department while the authorized list is loading", () => {
    listStaff.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    render(<AppointmentManagement {...baseProps} departments={[]} departmentsLoading preferredDepartmentId="" canPublishAvailability />);
    expect(screen.queryByText(/No departments are available in this hospital context/)).not.toBeInTheDocument();
    expect(screen.queryByText("Choose a department before loading appointments.")).not.toBeInTheDocument();
  });

  it("explains why appointment loading and availability publishing need a Department", () => {
    const cardiology = { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" };
    listStaff.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    render(<AppointmentManagement {...baseProps} departments={[...departments, cardiology]} preferredDepartmentId="" canPublishAvailability />);

    expect(screen.getByText("Choose a department before publishing provider availability.")).toBeInTheDocument();
    expect(screen.getByText("Choose a department before loading appointments.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish availability" })).toHaveAttribute("aria-describedby", "availability-publish-prerequisite");
    expect(screen.getByRole("button", { name: "Load appointments" })).toHaveAttribute("aria-describedby", "appointment-list-prerequisite");
  });

  it("forwards a changed Department to the shared workspace preference", () => {
    render(<AppointmentManagement {...baseProps} />);
    fireEvent.change(screen.getByLabelText("Department"), { target: { value: "department-1" } });
    expect(baseProps.onDepartmentChange).toHaveBeenCalledWith("department-1");
  });

  it("auto-loads appointments when the workspace opens with a valid shared Department", async () => {
    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" isActive />);
    await waitFor(() => expect(list).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, undefined, 1
    ));
    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();
  });

  it("auto-refreshes appointments for a bounded date range and blocks an overlong range", async () => {
    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" isActive />);
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const from = new Date(today);
    from.setUTCDate(from.getUTCDate() - 5);
    const tooFar = new Date(from);
    tooFar.setUTCDate(tooFar.getUTCDate() + 32);
    const fromStr = fmt(from);
    const tooFarStr = fmt(tooFar);

    fireEvent.change(screen.getByLabelText("From local date"), { target: { value: fromStr } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      "department-1", fromStr, expect.any(String), undefined, undefined, 1
    ));
    fireEvent.change(screen.getByLabelText("To local date"), { target: { value: tooFarStr } });
    expect(await screen.findByText("Appointment searches are limited to 31 inclusive calendar days.")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Load appointments" })).toBeDisabled();
  });

  it("shows the provider appointment filter to staff readers without availability publishing permission", async () => {
    listStaff.mockResolvedValue({
      items: [{
        id: "provider-1", staffCode: "DOC-01", givenName: "Asha", middleName: null, familyName: "Patil",
        providerDesignation: "Consultant", isActive: true, createdAtUtc: "", updatedAtUtc: "",
        assignments: [{
          id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1",
          effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true
        }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    render(<AppointmentManagement {...baseProps} canReadStaff preferredDepartmentId="department-1" isActive />);
    await waitFor(() => expect(document.getElementById("appointment-list-provider")).toBeEnabled());
    expect(document.querySelector('#appointment-list-provider option[value="provider-1"]')).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish availability" })).not.toBeInTheDocument();
  });

  it("filters appointments by a provider assigned during the selected date range", async () => {
    listStaff.mockResolvedValue({
      items: [{
        id: "provider-1", staffCode: "DOC-01", givenName: "Asha", middleName: null, familyName: "Patil",
        providerDesignation: "Consultant", isActive: true, createdAtUtc: "", updatedAtUtc: "",
        assignments: [{
          id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1",
          effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true
        }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    render(<AppointmentManagement {...baseProps} canReadStaff preferredDepartmentId="department-1" isActive />);
    await waitFor(() => expect(document.getElementById("appointment-list-provider")).toBeEnabled());
    expect(document.querySelector('#appointment-list-provider option[value="provider-1"]')).toBeInTheDocument();
    fireEvent.change(document.getElementById("appointment-list-provider")!, { target: { value: "provider-1" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      "department-1", expect.any(String), expect.any(String), undefined, "provider-1", 1
    ));
  });

  it("does not auto-select or query an arbitrary Department when several are available", async () => {
    const cardiology = { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" };
    render(<AppointmentManagement {...baseProps} departments={[...departments, cardiology]} preferredDepartmentId="" isActive />);
    expect(screen.getByLabelText("Department")).toHaveValue("");
    expect(list).not.toHaveBeenCalled();
  });

  it("auto-refreshes the appointment list when the status filter changes", async () => {
    render(<AppointmentManagement {...baseProps} preferredDepartmentId="department-1" isActive />);
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "Booked" } });
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(list).toHaveBeenLastCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      "department-1", expect.any(String), expect.any(String), "Booked", undefined, 1
    );
  });

  it("keeps a checked-in booking visible and explains a cancellation conflict", async () => {
    cancel.mockRejectedValue(new ApiError(409));
    render(<AppointmentManagement {...baseProps} />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));

    expect(await screen.findByText("Patient reference · patient- · Provider · provider")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel appointment" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));

    await waitFor(() => expect(cancel).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId, "appointment-1"
    ));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The appointment or slot changed. Refresh the list and try again."
    );
    expect(screen.getByText("Booked", { selector: ".appointment-status" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel appointment" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Confirm cancellation" })).not.toBeInTheDocument();
  });

  it("shows provider name and designation when selecting a reschedule session", async () => {
    render(<AppointmentManagement {...baseProps} />);
    fireEvent.click(await screen.findByRole("button", { name: "Load appointments" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reschedule" }));
    expect(await screen.findByRole("option", { name: /Asha Patil · Consultant ·/ })).toBeInTheDocument();
  });

  it("refreshes the provider directory after staff records or assignments change", async () => {
    listStaff.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    const { rerender } = render(<AppointmentManagement {...baseProps} canPublishAvailability staffRevision={0} />);
    await waitFor(() => expect(listStaff).toHaveBeenCalledTimes(1));
    rerender(<AppointmentManagement {...baseProps} canPublishAvailability staffRevision={1} />);
    await waitFor(() => expect(listStaff).toHaveBeenCalledTimes(2));
  });

  it("publishes availability only for a provider assigned to the selected hospital and department", async () => {
    listStaff.mockResolvedValue({
      items: [{
        id: "provider-1", staffCode: "DOC-01", givenName: "Asha", middleName: null, familyName: "Patil",
        providerDesignation: "Consultant", isActive: true, createdAtUtc: "", updatedAtUtc: "",
        assignments: [{ id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1", effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    createAvailability.mockResolvedValue({
      id: "session-1", hospitalId: "hospital-1", departmentId: "department-1", providerStaffId: "provider-1",
      providerName: "Asha Patil", providerDesignation: "Consultant",
      localDate: "2026-11-26", startsAtUtc: "2026-11-26T03:30:00Z", endsAtUtc: "2026-11-26T07:30:00Z",
      slotDurationMinutes: 30, timeZoneId: "Asia/Kolkata", createdAtUtc: ""
    });
    render(<AppointmentManagement {...baseProps} canRead={false} canManage={false} canPublishAvailability />);
    fireEvent.change(await screen.findByLabelText("Provider"), { target: { value: "provider-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish availability" }));
    await waitFor(() => expect(createAvailability).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, baseProps.hospitalId,
      expect.objectContaining({ departmentId: "department-1", providerStaffId: "provider-1", timeZoneId: "Asia/Kolkata" })
    ));
    expect(await screen.findByText("Provider availability published. Reception can now book its slots.")).toBeInTheDocument();
  });

  it("explains when assigned staff are missing a Provider designation", async () => {
    listStaff.mockResolvedValue({
      items: [{
        id: "staff-1", staffCode: "DOC-01", givenName: "Solo", middleName: null, familyName: "Doctor",
        providerDesignation: null, isActive: true, createdAtUtc: "", updatedAtUtc: "",
        assignments: [{ id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1", effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    render(<AppointmentManagement {...baseProps} canRead={false} canManage={false} canPublishAvailability />);
    expect(await screen.findByText(/none have a Provider designation set/i)).toBeInTheDocument();
  });

  it("shows the server overlap message on 409 when publishing availability", async () => {
    listStaff.mockResolvedValue({
      items: [{
        id: "provider-1", staffCode: "DOC-01", givenName: "Asha", middleName: null, familyName: "Patil",
        providerDesignation: "Consultant", isActive: true, createdAtUtc: "", updatedAtUtc: "",
        assignments: [{ id: "assignment-1", hospitalId: "hospital-1", departmentId: "department-1", effectiveFrom: "2026-01-01", effectiveTo: null, isActive: true }]
      }],
      page: 1, pageSize: 100, totalCount: 1, totalPages: 1
    });
    createAvailability.mockRejectedValue(new ApiError(409));
    render(<AppointmentManagement {...baseProps} canRead={false} canManage={false} canPublishAvailability />);
    fireEvent.change(await screen.findByLabelText("Provider"), { target: { value: "provider-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Publish availability" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /overlapping availability session/i
    );
  });
});
