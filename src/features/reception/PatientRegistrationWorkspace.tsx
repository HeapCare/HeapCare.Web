import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { PatientJourneyProgress } from "../patientJourney/PatientJourneyProgress";
import type { PatientDuplicateCheck } from "../../api/heapcare";
import { getTodayBusinessDate } from "../../utils/businessDate";

export interface PatientRegistrationWorkspaceProps {
  hospitalSelected: boolean;
  hospitalTimeZoneId: string;
  canReturnToReception?: boolean;
  givenName: string;
  middleName: string;
  familyName: string;
  dateOfBirth: string;
  duplicateLoading: boolean;
  duplicateError: string;
  duplicateCheck: PatientDuplicateCheck | null;
  duplicateAcknowledged: boolean;
  registrationLoading: boolean;
  registrationError: string;
  registrationSuccess: string;
  onGivenNameChange: (value: string) => void;
  onMiddleNameChange: (value: string) => void;
  onFamilyNameChange: (value: string) => void;
  onDateOfBirthChange: (value: string) => void;
  onCheckDuplicates: () => void;
  onDuplicateAcknowledgedChange: (value: boolean) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function PatientRegistrationWorkspace({
  hospitalSelected,
  hospitalTimeZoneId,
  canReturnToReception = false,
  givenName,
  middleName,
  familyName,
  dateOfBirth,
  duplicateLoading,
  duplicateError,
  duplicateCheck,
  duplicateAcknowledged,
  registrationLoading,
  registrationError,
  registrationSuccess,
  onGivenNameChange,
  onMiddleNameChange,
  onFamilyNameChange,
  onDateOfBirthChange,
  onCheckDuplicates,
  onDuplicateAcknowledgedChange,
  onSubmit
}: PatientRegistrationWorkspaceProps) {
  const duplicatePrerequisite = !hospitalSelected
    ? "Select a hospital from the workspace context before checking for patient duplicates."
    : !givenName.trim()
      ? "Enter the patient's given name before checking for possible duplicates."
      : "";
  const registrationPrerequisite = !hospitalSelected
    ? "Select a hospital from the workspace context before registering a patient."
    : !duplicateCheck
      ? "Check for possible duplicates before registering a new patient."
      : duplicateCheck.hasMoreCandidates
        ? "More possible matches exist than are displayed. Follow the hospital identity-review procedure before registering."
        : !duplicateAcknowledged
          ? "Review the duplicate-check result and acknowledge the hospital identity-check procedure before registering."
          : "";
    return (
    <section className="section registration-section" id="patient-registration">
      <div className="section-heading">
        <div><label>PATIENT REGISTRATION</label><h2>Register a new patient</h2></div>
      </div>
      <PatientJourneyProgress
        activeStep={registrationSuccess ? "visit" : "patient"}
        patientStatus={registrationSuccess ? "registered" : "needed"}
        visitStatus="not-started"
        helperText={registrationSuccess
          ? canReturnToReception
            ? "The new patient is already selected in this session. Return to Reception to continue with an appointment or walk-in; you do not need to search again. The selection is cleared when you change the organization context."
            : "The patient is registered, but this membership cannot open Reception. Ask a hospital administrator to arrange an authorized handoff to a patient-search user."
          : "Enter the patient's details, complete the possible-duplicate review and register. Then return to Reception to select the patient for the next step."}
        actions={registrationSuccess && canReturnToReception
          ? [{ label: "Return to Reception and continue", to: "/reception#reception" }]
          : []}
      />
      <form className="search-panel" onSubmit={onSubmit}>
        <p className="helper-text">Patient master and hospital registration are created together by the API. Contact details are intentionally not collected in this initial workflow.</p>
        <div className="registration-grid">
          <div><label htmlFor="registration-given-name">Given name *</label><input id="registration-given-name" value={givenName} maxLength={100} onChange={event => onGivenNameChange(event.target.value)} disabled={!hospitalSelected || registrationLoading} required /></div>
          <div><label htmlFor="registration-middle-name">Middle name</label><input id="registration-middle-name" value={middleName} maxLength={100} onChange={event => onMiddleNameChange(event.target.value)} disabled={!hospitalSelected || registrationLoading} /></div>
          <div><label htmlFor="registration-family-name">Family name</label><input id="registration-family-name" value={familyName} maxLength={100} onChange={event => onFamilyNameChange(event.target.value)} disabled={!hospitalSelected || registrationLoading} /></div>
          <div><label htmlFor="registration-dob">Date of birth (if known)</label><input id="registration-dob" type="date" max={getTodayBusinessDate(hospitalTimeZoneId)} value={dateOfBirth} onChange={event => onDateOfBirthChange(event.target.value)} disabled={!hospitalSelected || registrationLoading} /></div>
        </div>
        <div className="registration-actions">
          {duplicatePrerequisite && <ActionPrerequisiteHint id="patient-duplicate-prerequisite">{duplicatePrerequisite}</ActionPrerequisiteHint>}
          <button type="button" aria-describedby={duplicatePrerequisite ? "patient-duplicate-prerequisite" : undefined} onClick={onCheckDuplicates} disabled={!hospitalSelected || !givenName.trim() || duplicateLoading || registrationLoading}>
            {duplicateLoading ? "Checking…" : "Check for possible duplicates"}
          </button>
        </div>
        {duplicateError && <p className="inline-error" role="alert">{duplicateError}</p>}
        {duplicateCheck && <div className="duplicate-review" aria-live="polite">
          <strong>{duplicateCheck.evaluated ? "Duplicate review completed" : "Manual identity review required"}</strong>
          <p>{duplicateCheck.evaluationMessage || (duplicateCheck.candidates.length ? "Review the possible matches below. Do not create a second record if this is the same person." : "No candidates were returned by the hospital-local check. This does not prove that no duplicate exists.")}</p>
          {duplicateCheck.candidates.length > 0 && <div className="duplicate-candidates">
            {duplicateCheck.candidates.map(candidate => <article key={candidate.patientId}>
              <strong>{[candidate.givenName,candidate.middleName,candidate.familyName].filter(Boolean).join(" ")}</strong>
              <span>DOB: {candidate.dateOfBirth}</span>
              <small>Match signals: {candidate.matchSignals.join(", ")}</small>
            </article>)}
          </div>}
          {duplicateCheck.hasMoreCandidates && <p className="inline-error">More possible candidates exist than are displayed. Stop and follow the hospital identity-review procedure before creating a record.</p>}
          <label className="review-confirmation">
            <input type="checkbox" checked={duplicateAcknowledged} onChange={event => onDuplicateAcknowledgedChange(event.target.checked)} disabled={duplicateCheck.hasMoreCandidates || registrationLoading} />
            <span>I reviewed the result and followed the hospital identity-check procedure. This is a new patient, not an existing candidate.</span>
          </label>
        </div>}
        {registrationError && <p className="inline-error" role="alert">{registrationError}</p>}
        {registrationSuccess && <>
          <p className="registration-success" role="status">{registrationSuccess}</p>
          <div className="next-steps-card" aria-label="Next steps to treat and bill this patient">
            <div>
              <strong>What to do next for this patient</strong>
              <p>Follow these 4 steps in order to complete the visit, prescription, pharmacy, and billing:</p>
            </div>
            <div className="next-steps-grid">
              {canReturnToReception && <Link className="next-step-link" to="/reception#reception">
                <span className="step-num">Step 1 · Arrival</span>
                <span className="step-title">Add to queue / Walk-in →</span>
                <span className="step-desc">Add as walk-in or book an appointment, then click Call &amp; Start</span>
              </Link>}
              <Link className="next-step-link" to="/clinical#clinical">
                <span className="step-num">Step 2 · Treatment &amp; Rx</span>
                <span className="step-title">Clinical worklist →</span>
                <span className="step-desc">Record diagnosis, treatment notes, and sign prescription</span>
              </Link>
              <Link className="next-step-link" to="/pharmacy#pharmacy">
                <span className="step-num">Step 3 · Medicines</span>
                <span className="step-title">Pharmacy operations →</span>
                <span className="step-desc">View signed Rx in inbox and dispense medicines</span>
              </Link>
              <Link className="next-step-link" to="/billing#billing">
                <span className="step-num">Step 4 · Payment</span>
                <span className="step-title">Billing &amp; payments →</span>
                <span className="step-desc">Issue invoice, record UPI/cash payment, print receipt</span>
              </Link>
            </div>
          </div>
        </>}
        <div className="registration-actions">
          {registrationPrerequisite && <ActionPrerequisiteHint id="patient-registration-prerequisite">{registrationPrerequisite}</ActionPrerequisiteHint>}
          <button type="submit" aria-describedby={registrationPrerequisite ? "patient-registration-prerequisite" : undefined} disabled={!duplicateCheck || !duplicateAcknowledged || duplicateCheck.hasMoreCandidates || registrationLoading}>
            {registrationLoading ? "Registering…" : "Register patient"}
          </button>
        </div>
      </form>
    </section>
  );
}
