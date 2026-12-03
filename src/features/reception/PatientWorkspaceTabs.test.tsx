import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Patient } from "../../api/heapcare";
import { PatientWorkspaceTabs } from "./PatientWorkspaceTabs";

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
