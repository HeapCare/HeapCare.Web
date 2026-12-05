import { Link } from "react-router-dom";

export type PatientJourneyStep = "patient" | "visit" | "queue";
export type PatientJourneyPatientStatus = "needed" | "selected" | "registered";
export type PatientJourneyVisitStatus = "not-started" | "appointment-booked" | "walk-in" | "cancelled";

export interface PatientJourneyAction {
  label: string;
  to: string;
}

export interface PatientJourneyProgressProps {
  activeStep: PatientJourneyStep;
  patientStatus: PatientJourneyPatientStatus;
  visitStatus: PatientJourneyVisitStatus;
  queueStatus?: string | null;
  queueTokenNumber?: number | null;
  helperText: string;
  actions?: readonly PatientJourneyAction[];
}

type StepState = "complete" | "current" | "upcoming" | "stopped";

export function getQueueJourneyStatusLabel(status: string | null | undefined): string {
  if (!status?.trim()) return "Not recorded";
  const key = status.replace(/[\s_-]/g, "").toLowerCase();
  const known: Record<string, string> = {
    waiting: "Waiting",
    called: "Called",
    inprogress: "In progress",
    completed: "Completed",
    cancelled: "Cancelled",
    noshow: "No-show"
  };
  if (known[key]) return known[key];
  const readable = status
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

export function getQueueJourneyStatusGuidance(status: string | null | undefined, canReviewQueue = true): string {
  const label = getQueueJourneyStatusLabel(status);
  const key = status?.replace(/[\s_-]/g, "").toLowerCase();
  if (!canReviewQueue) {
    if (key === "cancelled" || key === "noshow") {
      return `The last recorded queue status is ${label}. This entry is no longer active. Ask staff with department-queue access to verify the queue before creating another visit.`;
    }
    if (key === "completed") {
      return `The last recorded queue status is ${label}. Ask staff with department-queue access to refresh the queue before deciding whether another visit is needed.`;
    }
    return `The last recorded queue status is ${label}. Ask staff with department-queue access to refresh the queue before taking the next action.`;
  }
  if (key === "completed") {
    return "The last recorded queue status is Completed. Refresh the department queue before deciding whether another visit is needed.";
  }
  if (key === "cancelled" || key === "noshow") {
    return `The last recorded queue status is ${label}. This entry is no longer active. Refresh the department queue before creating another visit to avoid a duplicate.`;
  }
  if (key === "waiting" || key === "called" || key === "inprogress") {
    return `The last recorded queue status is ${label}. Open the department queue to refresh its current status before taking the next action.`;
  }
  return `The last recorded queue status is ${label}. Refresh the department queue before continuing.`;
}


function stateFor(step: PatientJourneyStep, activeStep: PatientJourneyStep, completed: boolean): StepState {
  if (completed) return "complete";
  if (step === activeStep) return "current";
  return "upcoming";
}

export function PatientJourneyProgress({
  activeStep,
  patientStatus,
  visitStatus,
  queueStatus,
  queueTokenNumber,
  helperText,
  actions = []
}: PatientJourneyProgressProps) {
  const patientState = stateFor("patient", activeStep, patientStatus !== "needed");
  const visitState = visitStatus === "cancelled" ? "stopped" : stateFor("visit", activeStep, visitStatus !== "not-started");
  const queueStatusKey = queueStatus?.replace(/[\s_-]/g, "").toLowerCase();
  const queueCompleted = queueStatusKey === "completed";
  const queueStopped = queueStatusKey === "cancelled" || queueStatusKey === "noshow";
  const queueState = queueStopped ? "stopped" : stateFor("queue", activeStep, queueCompleted);
  const patientDescription = patientStatus === "selected"
    ? "Existing patient selected"
    : patientStatus === "registered"
      ? "New patient registered"
      : "Find an existing patient or register a new one";
  const visitDescription = visitStatus === "appointment-booked"
    ? "Appointment booked"
    : visitStatus === "walk-in"
      ? "Walk-in added"
      : visitStatus === "cancelled"
        ? "Appointment cancelled"
        : "Book an appointment or choose a walk-in";
  const queueDescription = queueStatus
    ? `Token ${queueTokenNumber === undefined || queueTokenNumber === null ? "—" : String(queueTokenNumber).padStart(2, "0")} · Last recorded: ${getQueueJourneyStatusLabel(queueStatus)}`
    : "Check in or add a walk-in to the department queue";

  const steps: Array<{ id: PatientJourneyStep; number: string; title: string; description: string; state: StepState }> = [
    { id: "patient", number: "01", title: "Patient", description: patientDescription, state: patientState },
    { id: "visit", number: "02", title: "Appointment or walk-in", description: visitDescription, state: visitState },
    { id: "queue", number: "03", title: "Arrival and queue", description: queueDescription, state: queueState }
  ];

  return (
    <section className="patient-journey-progress" aria-label="Outpatient patient journey">
      <div className="patient-journey-progress-heading">
        <div>
          <p>OUTPATIENT JOURNEY</p>
          <h3>From patient search to queue</h3>
        </div>
        <span>Appointments are optional. Walk-ins can go directly to the queue.</span>
      </div>
      <ol className="patient-journey-steps">
        {steps.map(step => (
          <li
            key={step.id}
            className={`patient-journey-step patient-journey-step-${step.state}`}
            aria-current={step.state === "current" ? "step" : undefined}
          >
            <span className="patient-journey-step-number" aria-hidden="true">
              {step.state === "complete" ? "✓" : step.state === "stopped" ? "!" : step.number}
            </span>
            <span className="patient-journey-step-copy">
              <strong>{step.title}</strong>
              <small>{step.description}</small>
              <em>{step.state === "complete" ? "Complete" : step.state === "current" ? "Current step" : step.state === "stopped" ? "Stopped" : "Next"}</em>
            </span>
          </li>
        ))}
      </ol>
      <p className="patient-journey-guidance" role="status">{helperText}</p>
      {actions.length > 0 && (
        <nav className="patient-journey-actions" aria-label="Patient journey actions">
          {actions.map(action => <Link key={action.to} to={action.to}>{action.label}</Link>)}
        </nav>
      )}
    </section>
  );
}
