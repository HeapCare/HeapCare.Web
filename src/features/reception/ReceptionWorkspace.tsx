import { Link } from "react-router-dom";
import { PatientSearchResults } from "./PatientSearchResults";
import type { Appointment, Patient, PatientIdentifier, QueueEntry } from "../../api/heapcare";
import { getQueueJourneyStatusGuidance, PatientJourneyProgress } from "../patientJourney/PatientJourneyProgress";

export type PatientSearchMode = "name" | "mrn";

export interface ReceptionWorkspaceProps {
  hasSelectedHospital: boolean;
  patientSearchMode: PatientSearchMode;
  patientQuery: string;
  searchLoading: boolean;
  isWorkflowBusy: boolean;
  canReadPatientIdentifiers: boolean;
  searchError: string;
  hasSearched: boolean;
  patientPage: number;
  patientTotal: number;
  patientTotalPages: number;
  patients: Patient[];
  selectedPatientId?: string;
  matchedPatientIdentifier?: PatientIdentifier | null;
  bookedAppointment?: Appointment | null;
  queueEntry?: QueueEntry | null;
  canRegisterPatients?: boolean;
  canBookAppointments: boolean;
  canStartWalkIn?: boolean;
  canAccessQueue?: boolean;
  onSearchModeChange: (mode: PatientSearchMode) => void;
  onQueryChange: (query: string) => void;
  onSearch: (page?: number) => void;
  onSelectPatient: (patient: Patient) => void;
}

export function ReceptionWorkspace({
  hasSelectedHospital,
  patientSearchMode,
  patientQuery,
  searchLoading,
  isWorkflowBusy,
  canReadPatientIdentifiers,
  searchError,
  hasSearched,
  patientPage,
  patientTotal,
  patientTotalPages,
  patients,
  selectedPatientId,
  matchedPatientIdentifier = null,
  bookedAppointment = null,
  queueEntry = null,
  canRegisterPatients = false,
  canBookAppointments,
  canStartWalkIn = false,
  canAccessQueue = false,
  onSearchModeChange,
  onQueryChange,
  onSearch,
  onSelectPatient
}: ReceptionWorkspaceProps) {
  const appointmentCancelled = bookedAppointment?.status.toLowerCase() === "cancelled";
  const canSearch = hasSelectedHospital && !searchLoading && !isWorkflowBusy &&
    (patientSearchMode === "name" ? patientQuery.trim().length >= 2 : patientQuery.trim().length > 0);

  return (
    <section className="section reception-section" id="reception">
      <div className="section-heading"><div><label>RECEPTION</label><h2>Find a registered patient</h2></div></div>
      <PatientJourneyProgress
        activeStep={!selectedPatientId ? "patient" : queueEntry || (bookedAppointment && !appointmentCancelled) ? "queue" : "visit"}
        patientStatus={selectedPatientId ? "selected" : "needed"}
        visitStatus={appointmentCancelled ? "cancelled" : bookedAppointment ? "appointment-booked" : queueEntry ? "walk-in" : "not-started"}
        queueStatus={queueEntry?.status}
        queueTokenNumber={queueEntry?.tokenNumber}
        helperText={!selectedPatientId
          ? "Start by finding a registered patient. For a new patient, complete the duplicate review and registration first."
          : queueEntry
            ? getQueueJourneyStatusGuidance(queueEntry.status, canAccessQueue)
            : appointmentCancelled
            ? "The appointment was cancelled. Book another time or register a walk-in if the patient still needs a visit."
            : bookedAppointment
              ? canBookAppointments
                ? "The appointment is booked. Continue to Appointment Booking to check the patient in when they arrive."
                : "The appointment is booked, but check-in is not assigned to this membership. Ask an authorized appointments user to complete arrival check-in."
              : canBookAppointments && canStartWalkIn && canAccessQueue
                ? "Patient selected. Choose a scheduled appointment or register a walk-in directly in Queue. An appointment is optional."
                : canBookAppointments
                  ? "Patient selected. Book a scheduled appointment before the patient arrives."
                  : canStartWalkIn && canAccessQueue
                    ? "Patient selected. Register a direct walk-in in Queue; an appointment is optional."
                    : canAccessQueue
                      ? "This membership can review the department queue but cannot book appointments or register walk-ins."
                      : "Patient selected. Appointment booking and walk-in registration are not assigned to this membership."}
        actions={!selectedPatientId
          ? canRegisterPatients ? [{ label: "Register a new patient", to: "/patient-registration#patient-registration" }] : []
          : queueEntry
            ? canAccessQueue ? [{ label: "View department queue", to: "/queue#queue" }] : []
            : appointmentCancelled
              ? [
                  ...(canBookAppointments ? [{ label: "Book another appointment", to: "/appointment-management#appointment-management" }] : []),
                  ...(canStartWalkIn && canAccessQueue ? [{ label: "Register a walk-in", to: "/queue#queue" }] : []),
                  ...(!canBookAppointments && !canStartWalkIn && canAccessQueue ? [{ label: "View department queue", to: "/queue#queue" }] : [])
                ]
              : bookedAppointment
                ? canBookAppointments ? [{ label: "Continue appointment and check-in", to: "/appointment-management#appointment-management" }] : []
                : [
                  ...(canBookAppointments ? [{ label: "Book an appointment", to: "/appointment-management#appointment-management" }] : []),
                  ...(canStartWalkIn && canAccessQueue ? [{ label: "Register a walk-in", to: "/queue#queue" }] : []),
                  ...(!canBookAppointments && !canStartWalkIn && canAccessQueue ? [{ label: "View department queue", to: "/queue#queue" }] : [])
                ]}
      />
      <div className="search-panel">
        <div className="appointment-grid">
          <div>
            <label htmlFor="patient-search-mode">Search by</label>
            <select id="patient-search-mode" value={patientSearchMode} onChange={event => onSearchModeChange(event.target.value as PatientSearchMode)} disabled={!hasSelectedHospital || searchLoading || isWorkflowBusy}>
              <option value="name">Patient name</option>
              {canReadPatientIdentifiers && <option value="mrn">Medical record number (MRN)</option>}
            </select>
          </div>
          <div>
            <label htmlFor="patient-search">{patientSearchMode === "mrn" ? "Medical record number (MRN)" : "Patient name"}</label>
            <div className="search-row">
              <input id="patient-search" type="search" value={patientQuery} onChange={event => onQueryChange(event.target.value)} placeholder={patientSearchMode === "mrn" ? "Enter the exact hospital MRN" : "Search by given or family name"} disabled={!hasSelectedHospital || searchLoading || isWorkflowBusy}/>
              <button onClick={() => onSearch()} disabled={!canSearch}>{searchLoading ? "Searching…" : "Search patients"}</button>
            </div>
          </div>
        </div>
        <p className="helper-text">{patientSearchMode === "mrn" ? "Exact MRN lookup is limited to the selected hospital and requires patient identifier read permission." : "Search is limited to the selected hospital. Results are not stored in browser storage."}</p>
        {searchError && <p className="inline-error" role="alert">{searchError}</p>}
        {hasSearched && <p className="result-count" role="status">Showing {patientTotal === 0 ? 0 : (patientPage - 1) * 25 + 1}–{Math.min(patientPage * 25,patientTotal)} of {patientTotal} matching patients</p>}
        {hasSearched && patients.length === 0 && <>
          <p className="inline-status" role="status">No matching patients were found.</p>
          {canRegisterPatients && <div className="reception-no-match-next-step">
            <p>Before saving a new record, the registration flow will ask you to review possible duplicate patients.</p>
            <Link className="button button-secondary" to="/patient-registration#patient-registration">Register a new patient</Link>
          </div>}
        </>}
        {patients.length > 0 && <PatientSearchResults
          patients={patients}
          selectedPatientId={selectedPatientId}
          matchedPatientIdentifier={matchedPatientIdentifier}
          disabled={isWorkflowBusy}
          onSelect={onSelectPatient}
        />}
        {hasSearched && patientTotalPages > 1 && <div className="pagination"><button onClick={() => onSearch(patientPage - 1)} disabled={searchLoading || patientPage <= 1}>Previous</button><span>Page {patientPage} of {patientTotalPages}</span><button onClick={() => onSearch(patientPage + 1)} disabled={searchLoading || patientPage >= patientTotalPages}>Next</button></div>}
      </div>
    </section>
  );
}
