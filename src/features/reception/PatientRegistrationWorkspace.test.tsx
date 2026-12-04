import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { PatientDuplicateCheck } from "../../api/heapcare";
import { PatientRegistrationWorkspace } from "./PatientRegistrationWorkspace";

const duplicateCheck: PatientDuplicateCheck = {
  evaluated: true,
  evaluationMessage: "Review the possible candidates.",
  candidates: [{
    patientId: "patient-1",
    givenName: "Asha",
    middleName: "R.",
    familyName: "Patil",
    dateOfBirth: "1990-04-12",
    registeredAtUtc: "2026-11-27T00:00:00Z",
    matchSignals: ["Name"]
  }],
  hasMoreCandidates: false
};

function renderWorkspace(overrides: Partial<ComponentProps<typeof PatientRegistrationWorkspace>> = {}) {
  const props: ComponentProps<typeof PatientRegistrationWorkspace> = {
    hospitalSelected: true,
    hospitalTimeZoneId: "Asia/Kolkata",
    canReturnToReception: false,
    givenName: "Asha",
    middleName: "R.",
    familyName: "Patil",
    dateOfBirth: "1990-04-12",
    duplicateLoading: false,
    duplicateError: "",
    duplicateCheck: null,
    duplicateAcknowledged: false,
    registrationLoading: false,
    registrationError: "",
    registrationSuccess: "",
    onGivenNameChange: vi.fn(),
    onMiddleNameChange: vi.fn(),
    onFamilyNameChange: vi.fn(),
    onDateOfBirthChange: vi.fn(),
    onCheckDuplicates: vi.fn(),
    onDuplicateAcknowledgedChange: vi.fn(),
    onSubmit: vi.fn(event => event.preventDefault()),
    ...overrides
  };
  return { ...render(<MemoryRouter><PatientRegistrationWorkspace {...props}/></MemoryRouter>), props };
}

describe("PatientRegistrationWorkspace", () => {
  it("explains that the newly registered patient is already selected before returning to Reception", () => {
    renderWorkspace({ registrationSuccess: "Patient Asha Patil was registered successfully.", canReturnToReception: true });
    expect(screen.getByText("New patient registered")).toBeInTheDocument();
    expect(screen.getByText(/already selected in this session/)).toBeInTheDocument();
    expect(screen.getByText(/do not need to search again/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to Reception and continue" })).toHaveAttribute("href", "/reception#reception");
    expect(screen.queryByRole("link", { name: "Return to Reception and find this patient" })).not.toBeInTheDocument();
  });

  it("does not offer an inaccessible Reception handoff after registration", () => {
    renderWorkspace({ registrationSuccess: "Patient Asha Patil was registered successfully.", canReturnToReception: false });
    expect(screen.getByText(/cannot open Reception/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Return to Reception and find this patient" })).not.toBeInTheDocument();
  });

  it("requires duplicate evaluation and explicit acknowledgement before registration", () => {
    renderWorkspace();
    expect(screen.getByRole("button", { name: "Check for possible duplicates" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Register patient" })).toBeDisabled();
  });

  it("explains hospital, duplicate-check and acknowledgement prerequisites", () => {
    const { rerender, props } = renderWorkspace({ hospitalSelected: false });
    expect(screen.getByText("Select a hospital from the workspace context before checking for patient duplicates.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check for possible duplicates" })).toHaveAttribute("aria-describedby", "patient-duplicate-prerequisite");
    expect(screen.getByText("Select a hospital from the workspace context before registering a patient.")).toBeInTheDocument();

    rerender(<MemoryRouter><PatientRegistrationWorkspace {...props} hospitalSelected={true} duplicateCheck={duplicateCheck}  /></MemoryRouter>);
    expect(screen.getByText("Review the duplicate-check result and acknowledge the hospital identity-check procedure before registering.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Register patient" })).toHaveAttribute("aria-describedby", "patient-registration-prerequisite");
  });

  it("shows candidate evidence and reports the acknowledgement before enabling submit", () => {
    const { props, rerender } = renderWorkspace({ duplicateCheck });
    expect(screen.getByText("Asha R. Patil")).toBeInTheDocument();
    expect(screen.getByText("Match signals: Name")).toBeInTheDocument();
    const acknowledgement = screen.getByRole("checkbox", { name: /I reviewed the result/ });
    fireEvent.click(acknowledgement);
    expect(props.onDuplicateAcknowledgedChange).toHaveBeenCalledWith(true);
    rerender(<MemoryRouter><PatientRegistrationWorkspace {...props} duplicateAcknowledged={true} /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "Register patient" })).toBeEnabled();
  });

  it("uses the selected hospital's local date as the latest permitted date of birth", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
    try {
      renderWorkspace({ hospitalTimeZoneId: "Asia/Kolkata" });
      expect(screen.getByLabelText("Date of birth (if known)")).toHaveAttribute("max", "2026-12-03");
    } finally {
      vi.useRealTimers();
    }
  });

  it("disables identity operations when no hospital is selected", () => {
    renderWorkspace({ hospitalSelected: false });
    expect(screen.getByLabelText("Given name *")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Check for possible duplicates" })).toBeDisabled();
  });

  it("does not allow acknowledgement when the duplicate result is truncated", () => {
    renderWorkspace({ duplicateCheck: { ...duplicateCheck, hasMoreCandidates: true } });
    expect(screen.getByRole("checkbox", { name: /I reviewed the result/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Register patient" })).toBeDisabled();
  });
});
