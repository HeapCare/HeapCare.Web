import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Patient } from "../../api/heapcare";
import {
  addOrActivatePatientWorkspace,
  MAX_OPEN_PATIENT_WORKSPACES,
  PatientWorkspaceTabs
} from "./PatientWorkspaceTabs";

const patientA: Patient = {
  id: "patient-a",
  givenName: "Asha",
  middleName: "R.",
  familyName: "Patil",
  dateOfBirth: "1990-04-12",
  hospitalId: "hospital-a",
  registeredAtUtc: "2026-12-03T08:00:00Z"
};

const patientB: Patient = {
  ...patientA,
  id: "patient-b",
  givenName: "Ravi",
  middleName: null,
  familyName: "Deshmukh"
};

describe("PatientWorkspaceTabs", () => {
  it("does not silently evict an existing patient when the five-workspace limit is reached", () => {
    const openPatients = Array.from({ length: MAX_OPEN_PATIENT_WORKSPACES }, (_, index) => ({
      ...patientA,
      id: `patient-${index + 1}`
    }));

    const result = addOrActivatePatientWorkspace(openPatients, patientB);

    expect(result.limitReached).toBe(true);
    expect(result.patients).toEqual(openPatients);
    expect(result.patients.map(patient => patient.id)).not.toContain(patientB.id);
  });

  it("reactivates an existing patient even when all five workspaces are open", () => {
    const openPatients = Array.from({ length: MAX_OPEN_PATIENT_WORKSPACES }, (_, index) => ({
      ...patientA,
      id: `patient-${index + 1}`
    }));
    const existingPatient = openPatients[1];

    const result = addOrActivatePatientWorkspace(openPatients, existingPatient);

    expect(result.limitReached).toBe(false);
    expect(result.patients).toHaveLength(MAX_OPEN_PATIENT_WORKSPACES);
    expect(result.patients[MAX_OPEN_PATIENT_WORKSPACES - 1].id).toBe(existingPatient.id);
  });

  it("shows an actionable status when the workspace limit blocks a new patient", () => {
    render(
      <PatientWorkspaceTabs
        patients={[patientA]}
        activePatientId={patientA.id}
        limitReached
        onSelectPatient={vi.fn()}
        onClosePatient={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Five patient workspaces are already open. Close one, then select the patient again."
    );
  });
  it("renders only patient names and marks the active workspace", () => {
    render(
      <PatientWorkspaceTabs
        patients={[patientA, patientB]}
        activePatientId="patient-a"
        onSelectPatient={vi.fn()}
        onClosePatient={vi.fn()}
      />
    );

    expect(screen.getByRole("navigation", { name: "Open patient workspaces" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open patient Asha R. Patil" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Open patient Ravi Deshmukh" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText(/MRN|date of birth|clinical/i)).not.toBeInTheDocument();
    expect(screen.getByText("2 of 5")).toBeInTheDocument();
  });

  it("activates a selected patient without performing a new lookup", () => {
    const onSelectPatient = vi.fn();
    render(
      <PatientWorkspaceTabs
        patients={[patientA, patientB]}
        activePatientId="patient-a"
        onSelectPatient={onSelectPatient}
        onClosePatient={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Open patient Ravi Deshmukh" }));
    expect(onSelectPatient).toHaveBeenCalledWith(patientB);
  });

  it("closes a workspace by patient id", () => {
    const onClosePatient = vi.fn();
    render(
      <PatientWorkspaceTabs
        patients={[patientA]}
        activePatientId="patient-a"
        onSelectPatient={vi.fn()}
        onClosePatient={onClosePatient}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Close patient Asha R. Patil" }));
    expect(onClosePatient).toHaveBeenCalledWith("patient-a");
  });

  it("disables selection and close actions while a workflow mutation is active", () => {
    render(
      <PatientWorkspaceTabs
        patients={[patientA]}
        activePatientId="patient-a"
        disabled
        onSelectPatient={vi.fn()}
        onClosePatient={vi.fn()}
      />
    );

    expect(screen.getByRole("button", { name: "Open patient Asha R. Patil" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close patient Asha R. Patil" })).toBeDisabled();
  });

  it("renders nothing when no patient has been selected", () => {
    const { container } = render(
      <PatientWorkspaceTabs
        patients={[]}
        activePatientId={null}
        onSelectPatient={vi.fn()}
        onClosePatient={vi.fn()}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
