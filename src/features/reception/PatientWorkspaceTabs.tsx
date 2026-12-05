import type { Patient } from "../../api/heapcare";

export const MAX_OPEN_PATIENT_WORKSPACES = 5;

export interface PatientWorkspaceActivation {
  patients: Patient[];
  limitReached: boolean;
}

/**
 * Keeps patient shortcuts session-only and prevents a new selection from
 * silently evicting an already-open patient workspace.
 */
export function addOrActivatePatientWorkspace(
  current: Patient[],
  patient: Patient
): PatientWorkspaceActivation {
  const alreadyOpen = current.some(item => item.id === patient.id);
  if (!alreadyOpen && current.length >= MAX_OPEN_PATIENT_WORKSPACES) {
    return { patients: current, limitReached: true };
  }

  return {
    patients: [...current.filter(item => item.id !== patient.id), patient],
    limitReached: false
  };
}

export interface PatientWorkspaceTabsProps {
  patients: Patient[];
  activePatientId: string | null;
  disabled?: boolean;
  limitReached?: boolean;
  onSelectPatient: (patient: Patient) => void;
  onClosePatient: (patientId: string) => void;
}

function patientDisplayName(patient: Patient): string {
  return [patient.givenName, patient.middleName, patient.familyName].filter(Boolean).join(" ") || "Unnamed patient";
}

/**
 * Session-only shortcuts for patient records already selected through an
 * authorized patient search or registration flow. The component does not
 * persist patient identifiers or fetch any patient data itself.
 */
export function PatientWorkspaceTabs({
  patients,
  activePatientId,
  disabled = false,
  limitReached = false,
  onSelectPatient,
  onClosePatient
}: PatientWorkspaceTabsProps) {
  if (patients.length === 0) return null;

  return (
    <nav className="patient-workspace-tabs" aria-label="Open patient workspaces">
      <div className="patient-workspace-tabs-heading">
        <span>OPEN PATIENTS</span>
        <small>{patients.length} of {MAX_OPEN_PATIENT_WORKSPACES}</small>
      </div>
      <ul>
        {patients.map(patient => {
          const name = patientDisplayName(patient);
          const active = patient.id === activePatientId;
          return (
            <li className={active ? "patient-workspace-tab patient-workspace-tab-active" : "patient-workspace-tab"} key={patient.id}>
              <button
                type="button"
                className="patient-workspace-tab-select"
                aria-label={`Open patient ${name}`}
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onSelectPatient(patient)}
              >
                <span>{name}</span>
                {active && <small>Current</small>}
              </button>
              <button
                type="button"
                className="patient-workspace-tab-close"
                aria-label={`Close patient ${name}`}
                title={`Close patient ${name}`}
                disabled={disabled}
                onClick={() => onClosePatient(patient.id)}
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          );
        })}
      </ul>
      {limitReached && (
        <p className="patient-workspace-limit-notice" role="status">
          Five patient workspaces are already open. Close one, then select the patient again. Your current patient context has been kept.
        </p>
      )}
      <p className="patient-workspace-tabs-note">Open patient shortcuts stay in this signed-in session and are cleared when your hospital or department context changes.</p>
    </nav>
  );
}
