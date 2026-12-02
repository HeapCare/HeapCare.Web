import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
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
    onBookAppointment: vi.fn(),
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
    rerender(<MemoryRouter><ReceptionWorkspace {...props} canReadPatientIdentifiers={true}/ /></MemoryRouter>);
    expect(screen.getByRole("option", { name: "Medical record number (MRN)" })).toBeInTheDocument();
  });

  it("requires two characters for name search and exact non-empty text for MRN search", () => {
    const { rerender, props } = renderWorkspace({ patientQuery: "A" });
    expect(screen.getByRole("button", { name: "Search patients" })).toBeDisabled();
    rerender(<MemoryRouter><ReceptionWorkspace {...props} canReadPatientIdentifiers={true} patientSearchMode="mrn" patientQuery="1"/ /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Search patients" })).toBeEnabled();
  });

  it("delegates search and query changes to the workspace controller", () => {
    const { props } = renderWorkspace();
    fireEvent.change(screen.getByLabelText("Patient name"), { target: { value: "Asha Patil" } });
    expect(props.onQueryChange).toHaveBeenCalledWith("Asha Patil");
    fireEvent.click(screen.getByRole("button", { name: "Search patients" }));
    expect(props.onSearch).toHaveBeenCalledWith();
  });

  it("offers a booking handoff only for a selected patient and an authorized user", () => {
    const onBookAppointment = vi.fn();
    const { rerender, props } = renderWorkspace({
      selectedPatientId: "patient-1",
      canBookAppointments: true,
      onBookAppointment
    });

    const bookButton = screen.getByRole("button", { name: "Book appointment with selected patient" });
    expect(bookButton).toBeEnabled();
    fireEvent.click(bookButton);
    expect(onBookAppointment).toHaveBeenCalledTimes(1);

    rerender(<MemoryRouter><ReceptionWorkspace {...props} canBookAppointments={false} / /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Book appointment with selected patient" })).not.toBeInTheDocument();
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

  it("disables patient operations when hospital context is not selected", () => {
    renderWorkspace({ hasSelectedHospital: false });
    expect(screen.getByLabelText("Patient name")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Search patients" })).toBeDisabled();
  });
});
