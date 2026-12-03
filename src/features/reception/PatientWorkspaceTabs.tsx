import type { Patient } from "../../api/heapcare";

export interface PatientWorkspaceTabsProps {
  patients: Patient[];
  activePatientId: string | null;
  disabled?: boolean;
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
  onSelectPatient,
  onClosePatient
}: PatientWorkspaceTabsProps) {
  if (patients.length === 0) return null;

  return (
    <nav className="patient-workspace-tabs" aria-label="Open patient workspaces">
      <div className="patient-workspace-tabs-heading">
        <span>OPEN PATIENTS</span>
        <small>{patients.length} of 5</small>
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
      <p className="patient-workspace-tabs-note">Open patient shortcuts stay in this signed-in session and are cleared when your hospital or department context changes.</p>
    </nav>
  );
}
