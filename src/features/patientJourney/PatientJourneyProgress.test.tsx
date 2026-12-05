import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { getQueueJourneyStatusGuidance, getQueueJourneyStatusLabel, PatientJourneyProgress } from "./PatientJourneyProgress";

function renderJourney(overrides: Partial<Parameters<typeof PatientJourneyProgress>[0]> = {}) {
  const props: Parameters<typeof PatientJourneyProgress>[0] = {
    activeStep: "patient",
    patientStatus: "needed",
    visitStatus: "not-started",
    helperText: "Find an existing patient or register a new one.",
    ...overrides
  };

  return render(
    <MemoryRouter>
      <PatientJourneyProgress {...props} />
    </MemoryRouter>
  );
}

describe("PatientJourneyProgress", () => {
  it("shows patient discovery as the current first step", () => {
    renderJourney();
    expect(screen.getByRole("region", { name: "Outpatient patient journey" })).toBeInTheDocument();
    expect(screen.getByText("Find an existing patient or register a new one")).toBeInTheDocument();
    expect(screen.getByText("Current step")).toBeInTheDocument();
    expect(screen.getByText("Appointments are optional. Walk-ins can go directly to the queue.")).toBeInTheDocument();
  });

  it("marks a selected patient complete and appointment booking as current", () => {
    renderJourney({
      activeStep: "visit",
      patientStatus: "selected",
      helperText: "Choose an appointment or continue with a walk-in."
    });
    const patientStep = screen.getByText("Patient").closest("li");
    const visitStep = screen.getByText("Appointment or walk-in").closest("li");
    expect(patientStep).toHaveClass("patient-journey-step-complete");
    expect(visitStep).toHaveAttribute("aria-current", "step");
  });

  it("shows a booked appointment and the queue token without implying dispensing or clinical completion", () => {
    renderJourney({
      activeStep: "queue",
      patientStatus: "selected",
      visitStatus: "appointment-booked",
      queueStatus: "Waiting",
      queueTokenNumber: 7,
      helperText: "Check the patient in and follow the queue token."
    });
    expect(screen.getByText("Appointment booked")).toBeInTheDocument();
    expect(screen.getByText("Token 07 · Last recorded: Waiting")).toBeInTheDocument();
    expect(screen.getByText("Check the patient in and follow the queue token.")).toHaveAttribute("role", "status");
    expect(screen.getByText("Arrival and queue").closest("li")).toHaveAttribute("aria-current", "step");
  });

  it("marks a cancelled appointment as stopped and not current", () => {
    renderJourney({
      activeStep: "visit",
      patientStatus: "selected",
      visitStatus: "cancelled",
      helperText: "The appointment was cancelled. Choose another slot or a walk-in."
    });

    const visitStep = screen.getByText("Appointment or walk-in").closest("li");
    expect(visitStep).toHaveClass("patient-journey-step-stopped");
    expect(visitStep).not.toHaveAttribute("aria-current");
    expect(visitStep).toHaveTextContent("Appointment cancelled");
    expect(screen.getByText("Stopped")).toBeInTheDocument();
    expect(screen.getByText("The appointment was cancelled. Choose another slot or a walk-in.")).toHaveAttribute("role", "status");
  });

  it("describes direct walk-in without requiring an appointment", () => {
    renderJourney({
      activeStep: "queue",
      patientStatus: "selected",
      visitStatus: "walk-in",
      queueStatus: "Waiting",
      queueTokenNumber: 12,
      helperText: "The patient has been added as a walk-in."
    });
    expect(screen.getByText("Walk-in added")).toBeInTheDocument();
    expect(screen.getByText("Token 12 · Last recorded: Waiting")).toBeInTheDocument();
  });

  it.each(["Cancelled", "NoShow"])("marks a %s queue entry as stopped rather than current", status => {
    renderJourney({
      activeStep: "queue",
      patientStatus: "selected",
      visitStatus: "appointment-booked",
      queueStatus: status,
      queueTokenNumber: 9,
      helperText: "This queue entry is no longer active."
    });

    const queueStep = screen.getByText("Arrival and queue").closest("li");
    expect(queueStep).toHaveClass("patient-journey-step-stopped");
    expect(queueStep).not.toHaveAttribute("aria-current");
    expect(screen.getByText(`Token 09 · Last recorded: ${status === "NoShow" ? "No-show" : status}`)).toBeInTheDocument();
    expect(screen.getByText("Stopped")).toBeInTheDocument();
    expect(screen.getByText("This queue entry is no longer active.")).toHaveAttribute("role", "status");
  });

  it("marks a completed queue entry as complete", () => {
    renderJourney({
      activeStep: "queue",
      patientStatus: "selected",
      visitStatus: "walk-in",
      queueStatus: "Completed",
      queueTokenNumber: 10,
      helperText: "The queue visit is complete."
    });

    const queueStep = screen.getByText("Arrival and queue").closest("li");
    expect(queueStep).toHaveClass("patient-journey-step-complete");
    expect(queueStep).not.toHaveAttribute("aria-current");
  });

  it("uses clear labels for API queue statuses", () => {
    expect(getQueueJourneyStatusLabel("InProgress")).toBe("In progress");
    expect(getQueueJourneyStatusLabel("NoShow")).toBe("No-show");
    expect(getQueueJourneyStatusLabel("Waiting")).toBe("Waiting");
    expect(getQueueJourneyStatusLabel(" in-progress ")).toBe("In progress");
    expect(getQueueJourneyStatusLabel("awaiting_review")).toBe("Awaiting review");
  });

  it.each([
    ["Waiting", "The last recorded queue status is Waiting."],
    ["Called", "The last recorded queue status is Called."],
    ["InProgress", "The last recorded queue status is In progress."],
    ["Completed", "The last recorded queue status is Completed."],
    ["Cancelled", "The last recorded queue status is Cancelled. This entry is no longer active."],
    ["NoShow", "The last recorded queue status is No-show. This entry is no longer active."]
  ])("explains the next safe step for the last recorded %s status", (status, expected) => {
    expect(getQueueJourneyStatusGuidance(status)).toContain(expected);
    expect(getQueueJourneyStatusGuidance(status)).toContain("department queue");
  });

  it("renders only explicitly supplied navigation actions", () => {
    renderJourney({
      actions: [{ label: "Return to Reception", to: "/reception#reception" }]
    });
    const link = screen.getByRole("link", { name: "Return to Reception" });
    expect(link).toHaveAttribute("href", "/reception#reception");
  });
});
