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
    ? `Token ${queueTokenNumber === undefined || queueTokenNumber === null ? "—" : String(queueTokenNumber).padStart(2, "0")} · ${queueStatus}`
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
