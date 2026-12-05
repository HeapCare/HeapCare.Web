import { within, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { Patient, PatientIdentifier } from "../../api/heapcare";
import { ReceptionWorkspace } from "./ReceptionWorkspace";

function renderWorkspace(overrides: Partial<ComponentProps<typeof ReceptionWorkspace>> = {}) {
  const props: ComponentProps<typeof ReceptionWorkspace> = {
    hasSelectedHospital: true,
    patientSearchMode: "name",
    patientQuery: "Asha",
    searchLoading: false,
    isWorkflowBusy: false,
    canReadPatientIdentifiers: false,
    searchError: "",
    hasSearched: false,
    patientPage: 1,
    patientTotal: 0,
    patientTotalPages: 0,
    patients: [],
    bookedAppointment: null,
    queueEntry: null,
    canRegisterPatients: false,
    canBookAppointments: false,
    canStartWalkIn: false,
    canAccessQueue: false,
    onSearchModeChange: vi.fn(),
    onQueryChange: vi.fn(),
    onSearch: vi.fn(),
    onSelectPatient: vi.fn(),
    ...overrides
  };
  return { ...render(<MemoryRouter><ReceptionWorkspace {...props}/></MemoryRouter>), props };
}

describe("ReceptionWorkspace", () => {
  it("shows MRN lookup only when identifier-read permission is present", () => {
    const { rerender, props } = renderWorkspace();
    expect(screen.queryByRole("option", { name: "Medical record number (MRN)" })).not.toBeInTheDocument();
    rerender(<MemoryRouter><ReceptionWorkspace {...props} canReadPatientIdentifiers={true} /></MemoryRouter>);
    expect(screen.getByRole("option", { name: "Medical record number (MRN)" })).toBeInTheDocument();
  });

  it("passes the exact MRN lookup result into the registered patient result", () => {
    const patient: Patient = {
      id: "patient-1",
      givenName: "Asha",
      middleName: null,
      familyName: "Patil",
      dateOfBirth: null,
      hospitalId: "hospital-1",
      registeredAtUtc: "2026-12-05T08:00:00Z"
    };
    const identifier: PatientIdentifier = {
      id: "identifier-1",
      patientId: patient.id,
      hospitalId: patient.hospitalId,
      typeCode: "MRN",
      value: "HC-000123",
      assignedAtUtc: "2026-12-05T08:00:00Z"
    };

    renderWorkspace({
      patients: [patient],
      hasSearched: true,
      patientSearchMode: "mrn",
      patientQuery: identifier.value,
      matchedPatientIdentifier: identifier
    });

    expect(screen.getByText("HC-000123", { exact: true })).toBeInTheDocument();
  });

  it("requires two characters for name search and exact non-empty text for MRN search", () => {
    const { rerender, props } = renderWorkspace({ patientQuery: "A" });
    expect(screen.getByRole("button", { name: "Search patients" })).toBeDisabled();
    rerender(<MemoryRouter><ReceptionWorkspace {...props} canReadPatientIdentifiers={true} patientSearchMode="mrn" patientQuery="1" /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Search patients" })).toBeEnabled();
  });

  it("delegates search and query changes to the workspace controller", () => {
    const { props } = renderWorkspace();
    fireEvent.change(screen.getByLabelText("Patient name"), { target: { value: "Asha Patil" } });
    expect(props.onQueryChange).toHaveBeenCalledWith("Asha Patil");
    fireEvent.click(screen.getByRole("button", { name: "Search patients" }));
    expect(props.onSearch).toHaveBeenCalledWith();
  });

  it("offers registration after no search matches only when registration permission is present", () => {
    renderWorkspace({
      hasSearched: true,
      patientTotal: 0,
      patientTotalPages: 0,
      patients: [],
      canRegisterPatients: true
    });

    expect(screen.getByText("No matching patients were found.")).toBeInTheDocument();
    const noMatchNextStep = screen.getByText("Before saving a new record, the registration flow will ask you to review possible duplicate patients.").closest(".reception-no-match-next-step");
    expect(noMatchNextStep).not.toBeNull();
    expect(within(noMatchNextStep as HTMLElement).getByRole("link", { name: "Register a new patient" })).toHaveAttribute("href", "/patient-registration#patient-registration");
  });

  it("does not offer registration from empty results to a read-only patient-search user", () => {
    renderWorkspace({
      hasSearched: true,
      patientTotal: 0,
      patientTotalPages: 0,
      patients: [],
      canRegisterPatients: false
    });

    expect(screen.getByText("No matching patients were found.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Register a new patient" })).not.toBeInTheDocument();
  });

  it("shows the outpatient journey and only permitted next actions", () => {
    renderWorkspace({
      selectedPatientId: "patient-1",
      canBookAppointments: true,
      canStartWalkIn: true,
      canAccessQueue: true
    });
    expect(screen.getByRole("region", { name: "Outpatient patient journey" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book an appointment" })).toHaveAttribute("href", "/appointment-management#appointment-management");
    expect(screen.getByRole("link", { name: "Register a walk-in" })).toHaveAttribute("href", "/queue#queue");
  });

  it("shows a cancelled appointment as stopped and exposes only authorized next actions", () => {
    renderWorkspace({
      selectedPatientId: "patient-1",
      bookedAppointment: {
        id: "appointment-1",
        hospitalId: "hospital-1",
        departmentId: "department-1",
        patientId: "patient-1",
        providerStaffId: "provider-1",
        availabilitySessionId: "session-1",
        slotStartsAtUtc: "2026-12-10T03:30:00Z",
        slotEndsAtUtc: "2026-12-10T04:00:00Z",
        status: "Cancelled",
        reason: null,
        createdAtUtc: "2026-11-26T00:00:00Z",
        rescheduledFromAppointmentId: null
      },
      canBookAppointments: true,
      canStartWalkIn: true,
      canAccessQueue: true
    });

    const visitStep = screen.getByText("Appointment or walk-in").closest("li");
    expect(visitStep).toHaveClass("patient-journey-step-stopped");
    expect(screen.getByText("Appointment cancelled")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book another appointment" })).toHaveAttribute("href", "/appointment-management#appointment-management");
    expect(screen.getByRole("link", { name: "Register a walk-in" })).toHaveAttribute("href", "/queue#queue");
    expect(screen.queryByRole("link", { name: "Continue appointment and check-in" })).not.toBeInTheDocument();
  });

  it.each([
    ["Waiting", "The last recorded queue status is Waiting."],
    ["Completed", "The last recorded queue status is Completed. Refresh the department queue"],
    ["Cancelled", "The last recorded queue status is Cancelled. This entry is no longer active."],
    ["NoShow", "The last recorded queue status is No-show. This entry is no longer active."]
  ])("explains the last recorded %s queue status in Reception", (status, guidance) => {
    renderWorkspace({
      selectedPatientId: "patient-1",
      queueEntry: {
        id: "queue-1",
        hospitalId: "hospital-1",
        departmentId: "department-1",
        queueDateLocal: "2026-12-05",
        tokenNumber: 7,
        status,
        checkedInAtUtc: "2026-12-05T04:00:00Z",
        calledAtUtc: null,
        startedAtUtc: null,
        completedAtUtc: null
      },
      canAccessQueue: true
    });
    expect(screen.getByText(guidance, { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View department queue" })).toHaveAttribute("href", "/queue#queue");
    expect(screen.getByText(/Token 07 · Last recorded:/)).toBeInTheDocument();
  });

  it("does not direct Reception users without queue access to refresh a page they cannot open", () => {
    renderWorkspace({
      selectedPatientId: "patient-1",
      queueEntry: {
        id: "queue-1",
        hospitalId: "hospital-1",
        departmentId: "department-1",
        queueDateLocal: "2026-12-05",
        tokenNumber: 7,
        status: "Waiting",
        checkedInAtUtc: "2026-12-05T04:00:00Z",
        calledAtUtc: null,
        startedAtUtc: null,
        completedAtUtc: null
      },
      canAccessQueue: false
    });

    expect(screen.getByText(
      "The last recorded queue status is Waiting. Ask staff with department-queue access to refresh the queue before taking the next action."
    )).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View department queue" })).not.toBeInTheDocument();
  });

  it("offers queue review without exposing walk-in mutation to a read-only queue user", () => {
    renderWorkspace({
      selectedPatientId: "patient-1",
      canBookAppointments: false,
      canStartWalkIn: false,
      canAccessQueue: true
    });
    expect(screen.getByText("This membership can review the department queue but cannot book appointments or register walk-ins.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View department queue" })).toHaveAttribute("href", "/queue#queue");
    expect(screen.queryByRole("link", { name: "Register a walk-in" })).not.toBeInTheDocument();
  });

  it("disables patient operations when hospital context is not selected", () => {
    renderWorkspace({ hasSelectedHospital: false });
    expect(screen.getByLabelText("Patient name")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Search patients" })).toBeDisabled();
  });
});
