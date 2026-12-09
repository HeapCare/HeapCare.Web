import "./ClinicalJourneyGuide.css";

type StepState = "complete" | "current" | "upcoming" | "stopped";

export interface ClinicalJourneyGuideProps {
  queueCount: number;
  queueLoading: boolean;
  queueLoaded?: boolean;
  queueFailed?: boolean;
  encounterStatus: string | null;
  identityConfirmed: boolean;
  canManageEncounter: boolean;
  canSignEncounter: boolean;
  canRequestInpatientAdmission: boolean;
}

function step(
  id: string,
  number: string,
  title: string,
  description: string,
  state: StepState
) {
  return { id, number, title, description, state };
}

export function ClinicalJourneyGuide({
  queueCount,
  queueLoading,
  queueLoaded = false,
  queueFailed = false,
  encounterStatus,
  identityConfirmed,
  canManageEncounter,
  canSignEncounter,
  canRequestInpatientAdmission
}: ClinicalJourneyGuideProps) {
  const signed = encounterStatus === "Signed";
  const closed = encounterStatus === "Closed";
  const cancelled = encounterStatus === "Cancelled";
  const hasEncounter = encounterStatus !== null;
  const consultationComplete = signed || closed;
  const consultationStopped = cancelled;

  const worklistState: StepState = hasEncounter ? "complete" : "current";
  const identityState: StepState = !hasEncounter
    ? "upcoming"
    : identityConfirmed
      ? "complete"
      : "current";
  const consultationState: StepState = !hasEncounter
    ? "upcoming"
    : consultationStopped
      ? "stopped"
      : !identityConfirmed
        ? "upcoming"
        : consultationComplete
          ? "complete"
          : "current";

  const worklistDescription = queueLoading
    ? "Loading the selected department's consultation worklist and recent completed visits"
    : queueFailed
      ? "The worklist could not be loaded. Review the error below and use Refresh to retry."
      : queueCount > 0
        ? `${queueCount} in-progress or completed visit${queueCount === 1 ? "" : "s"} available in the department worklist`
        : queueLoaded
          ? "No in-progress consultations or completed visits are available for the selected department and date"
          : "Select an authorized department and date. The worklist loads automatically when that context is available.";

  const identityDescription = !hasEncounter
    ? "Open an authorized queue-linked encounter first"
    : identityConfirmed
      ? "Identity confirmed for this encounter"
      : "Confirm the hospital patient registration before viewing chart details or documenting";

  const consultationDescription = cancelled
    ? "Unsigned encounter cancelled; editing and signing are unavailable"
    : closed
      ? "Encounter closed; signed content remains read-only"
      : signed
        ? "Encounter signed; use only separately authorized follow-up actions"
        : !hasEncounter || !identityConfirmed
          ? "Available after patient identity confirmation"
          : canManageEncounter
            ? "Review the note and save an authorized draft"
            : "This membership can review the encounter but cannot edit its note";

  const steps = [
    step("worklist", "01", "Department worklist", worklistDescription, worklistState),
    step("identity", "02", "Confirm patient identity", identityDescription, identityState),
    step("consultation", "03", "Consultation note", consultationDescription, consultationState)
  ];

  let guidance: string;
  if (!hasEncounter) {
    guidance = queueLoading
      ? "The clinical worklist is loading. Patient identity remains hidden in queue rows until you open an authorized encounter."
      : queueFailed
        ? "The clinical worklist could not be loaded. Review the error message below and use Refresh to retry. Patient identity is not shown in queue rows."
        : queueCount > 0
          ? "Review the selected department's worklist and open the appropriate in-progress queue entry or resume a completed visit. This list does not indicate individual clinician assignment. An encounter is linked to its queue entry; do not create a new encounter for a completed visit. Queue rows never expose patient identity; open the authorized encounter before viewing the patient chart."
          : queueLoaded
            ? "No in-progress consultations or completed visits are currently available for the selected department and date. Change the department/date or use Refresh to retry. Patient identity is not shown in queue rows."
            : "Select an authorized department and date. The clinical worklist loads automatically when both are available. Patient identity is not shown in queue rows.";
  } else if (cancelled) {
    guidance = identityConfirmed
      ? "This unsigned encounter is cancelled. Do not continue editing or signing it. Follow the authorized workflow before starting any new encounter."
      : "This unsigned encounter is cancelled. Do not continue editing or signing it. Patient identity confirmation is still required before viewing chart details.";
  } else if (!identityConfirmed) {
    guidance = "The hospital patient details have been loaded for this encounter. Verify the patient's identity before viewing history, reviewing prescriptions or documenting.";
  } else if (closed) {
    guidance = "This encounter is closed. Signed content remains read-only; any correction must be an attributed append-only amendment when separately authorized.";
  } else if (signed) {
    guidance = canRequestInpatientAdmission
      ? "The encounter is signed and read-only. A separate admission request may be available below when clinically indicated; approval and bed placement remain distinct decisions."
      : "The encounter is signed and read-only. Any follow-up, amendment or disposition must use its separate authorized workflow.";
  } else if (!canManageEncounter) {
    guidance = "Patient identity is confirmed. This membership can review the encounter but cannot edit the note. Draft editing and signing require their own permissions and server-side clinical privilege checks.";
  } else if (!canSignEncounter) {
    guidance = "Patient identity is confirmed. You may save an authorized draft. Signing is not assigned to this membership and also requires an active verified clinician identity, current credential and hospital/department privilege.";
  } else {
    guidance = "Patient identity is confirmed. Review the note carefully before signing. The API independently verifies the clinician identity, active credential and hospital/department privilege; signing makes the original note read-only.";
  }

  const statusLabel = !hasEncounter
    ? queueLoading
      ? "Loading work"
      : queueFailed
        ? "Load failed"
        : queueCount > 0
          ? "Work available"
          : queueLoaded
            ? "No work available"
            : "Select department/date"
    : !identityConfirmed
      ? "Identity confirmation required"
      : cancelled
        ? "Cancelled"
        : closed
          ? "Closed"
          : signed
            ? "Signed"
            : canManageEncounter
              ? canSignEncounter
                ? "Draft in progress"
                : "Draft access only"
              : "Read-only access";

  return (
    <section className="clinical-journey-guide" aria-label="Clinical consultation journey" aria-busy={queueLoading}>
      <div className="clinical-journey-guide-heading">
        <div>
          <p>CLINICAL WORKFLOW</p>
          <h3>From department worklist to consultation</h3>
        </div>
        <span className="clinical-journey-status" role="status">{statusLabel}</span>
      </div>
      <p className="clinical-journey-scope-note">This list is scoped to the selected department and date. It does not indicate individual clinician assignment.</p>
      <ol className="clinical-journey-steps">
        {steps.map(item => (
          <li
            key={item.id}
            className={`clinical-journey-step clinical-journey-step-${item.state}`}
            aria-current={item.state === "current" ? "step" : undefined}
          >
            <span className="clinical-journey-step-number" aria-hidden="true">
              {item.state === "complete" ? "✓" : item.state === "stopped" ? "!" : item.number}
            </span>
            <span className="clinical-journey-step-copy">
              <strong>{item.title}</strong>
              <small>{item.description}</small>
              <em>{item.state === "complete" ? "Complete" : item.state === "current" ? "Current step" : item.state === "stopped" ? "Stopped" : "Next"}</em>
            </span>
          </li>
        ))}
      </ol>
      <p className="clinical-journey-guidance" role="status">{guidance}</p>
    </section>
  );
}
