import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClinicalJourneyGuide } from "./ClinicalJourneyGuide";

function renderGuide(overrides: Partial<Parameters<typeof ClinicalJourneyGuide>[0]> = {}) {
  return render(
    <ClinicalJourneyGuide
      queueCount={2}
      queueLoading={false}
      encounterStatus={null}
      identityConfirmed={false}
      canManageEncounter={false}
      canSignEncounter={false}
      canRequestInpatientAdmission={false}
      {...overrides}
    />
  );
}

describe("ClinicalJourneyGuide", () => {
  it("starts at the worklist without exposing patient identity in queue guidance", () => {
    renderGuide();
    const guide = screen.getByRole("region", { name: "Clinical consultation journey" });
    expect(guide).toBeInTheDocument();
    expect(guide).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText("2 in-progress or completed visits available in the department worklist")).toBeInTheDocument();
    expect(screen.getByText(/Queue rows never expose patient identity/)).toBeInTheDocument();
    expect(screen.getByText("Work available")).toBeInTheDocument();
    expect(guide.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    expect(guide.querySelector('[aria-current="step"]')).toHaveTextContent("Department worklist");
    expect(screen.getByText(/scoped to the selected department and date.*does not indicate individual clinician assignment/)).toBeInTheDocument();
    expect(screen.getByText("From department worklist to consultation")).toBeInTheDocument();
  });

  it("does not describe the department/date queue as personally assigned clinician work", () => {
    renderGuide({ queueCount: 3 });

    expect(screen.getByText("3 in-progress or completed visits available in the department worklist")).toBeInTheDocument();
    expect(screen.queryByText("Assigned work")).not.toBeInTheDocument();
    expect(screen.getByText(/This list does not indicate individual clinician assignment/)).toBeInTheDocument();
  });

  it("announces loading and empty queue states distinctly", () => {
    const { rerender } = renderGuide({ queueLoading: true, queueCount: 0 });
    const guide = screen.getByRole("region", { name: "Clinical consultation journey" });
    expect(guide).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText("Loading the selected department's consultation worklist and recent completed visits")).toBeInTheDocument();
    expect(screen.getByText("Loading work")).toBeInTheDocument();

    rerender(
      <ClinicalJourneyGuide
        queueCount={0}
        queueLoading={false}
        queueLoaded={true}
        encounterStatus={null}
        identityConfirmed={false}
        canManageEncounter={false}
        canSignEncounter={false}
        canRequestInpatientAdmission={false}
      />
    );
    expect(screen.getByText("No work available")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Clinical consultation journey" })).toHaveAttribute("aria-busy", "false");
    expect(screen.getByText(/No in-progress consultations or completed visits are currently available for the selected department and date/)).toBeInTheDocument();
  });

  it("explains that the worklist loads automatically once department and date context are available", () => {
    renderGuide({ queueCount: 0 });
    expect(screen.getByText("Select department/date")).toBeInTheDocument();
    expect(screen.getByText(/worklist loads automatically when both are available/)).toBeInTheDocument();
  });

  it("distinguishes queue load failure from an empty worklist", () => {
    renderGuide({ queueCount: 0, queueFailed: true });
    expect(screen.getByText("Load failed")).toBeInTheDocument();
    expect(screen.getAllByText(/could not be loaded.*use Refresh to retry/)).toHaveLength(2);
  });

  it("requires patient identity confirmation before displaying chart-work guidance", () => {
    renderGuide({ encounterStatus: "InProgress", identityConfirmed: false, canManageEncounter: true });
    expect(screen.getByText("Identity confirmation required")).toBeInTheDocument();
    expect(screen.getByText(/Verify the patient's identity before viewing history/)).toBeInTheDocument();
    expect(screen.getByText("Confirm patient identity").closest("li")).toHaveAttribute("aria-current", "step");
    expect(screen.getByText(/Available after patient identity confirmation/)).toBeInTheDocument();
  });

  it("explains that review-only access cannot edit an encounter", () => {
    renderGuide({
      encounterStatus: "InProgress",
      identityConfirmed: true,
      canManageEncounter: false,
      canSignEncounter: false
    });
    expect(screen.getByText("Read-only access")).toBeInTheDocument();
    expect(screen.getByText(/can review the encounter but cannot edit the note/)).toBeInTheDocument();
  });

  it("distinguishes draft access from signing authority", () => {
    renderGuide({
      encounterStatus: "InProgress",
      identityConfirmed: true,
      canManageEncounter: true,
      canSignEncounter: false
    });
    expect(screen.getByText("Draft access only")).toBeInTheDocument();
    expect(screen.getByText(/Signing is not assigned to this membership/)).toBeInTheDocument();
    expect(screen.getByText("Consultation note").closest("li")).toHaveAttribute("aria-current", "step");
  });

  it("explains verified clinician prerequisites when signing permission is present", () => {
    renderGuide({
      encounterStatus: "InProgress",
      identityConfirmed: true,
      canManageEncounter: true,
      canSignEncounter: true
    });
    expect(screen.getByText("Draft in progress")).toBeInTheDocument();
    expect(screen.getByText(/API independently verifies the clinician identity/)).toBeInTheDocument();
  });

  it("keeps signed encounters read-only and describes admission as a separate authorized workflow", () => {
    renderGuide({
      encounterStatus: "Signed",
      identityConfirmed: true,
      canRequestInpatientAdmission: true
    });
    expect(screen.getByText("Signed")).toBeInTheDocument();
    expect(screen.getByText(/A separate admission request may be available/)).toBeInTheDocument();
    expect(screen.getByText("Consultation note").closest("li")).toHaveClass("clinical-journey-step-complete");
  });

  it("keeps a cancelled encounter stopped while patient identity confirmation remains required", () => {
    renderGuide({
      encounterStatus: "Cancelled",
      identityConfirmed: false,
      canManageEncounter: true,
      canSignEncounter: true
    });

    expect(screen.getByText("Identity confirmation required")).toBeInTheDocument();
    expect(screen.getByText("Confirm the hospital patient registration before viewing chart details or documenting")).toBeInTheDocument();
    const identityStep = screen.getByText("Confirm patient identity").closest("li");
    const consultationStep = screen.getByText("Consultation note").closest("li");
    expect(identityStep).toHaveAttribute("aria-current", "step");
    expect(consultationStep).toHaveClass("clinical-journey-step-stopped");
    expect(consultationStep).not.toHaveAttribute("aria-current");
    expect(consultationStep).toHaveTextContent("Unsigned encounter cancelled; editing and signing are unavailable");
    expect(screen.getByText(
      "This unsigned encounter is cancelled. Do not continue editing or signing it. Patient identity confirmation is still required before viewing chart details."
    )).toHaveAttribute("role", "status");
  });

  it("distinguishes closed and cancelled encounters as terminal states", () => {
    const { rerender } = renderGuide({ encounterStatus: "Closed", identityConfirmed: true });
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(screen.getByText(/This encounter is closed/)).toBeInTheDocument();

    rerender(
      <ClinicalJourneyGuide
        queueCount={0}
        queueLoading={false}
        encounterStatus="Cancelled"
        identityConfirmed={true}
        canManageEncounter={true}
        canSignEncounter={true}
        canRequestInpatientAdmission={false}
      />
    );
    expect(screen.getByText("Cancelled")).toBeInTheDocument();
    expect(screen.getByText(/This unsigned encounter is cancelled/)).toBeInTheDocument();
    expect(screen.getByText("Consultation note").closest("li")).toHaveClass("clinical-journey-step-stopped");
  });
});
