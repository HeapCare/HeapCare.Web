import { PatientSearchResults } from "./PatientSearchResults";
import type { Appointment, Patient, QueueEntry } from "../../api/heapcare";
import { PatientJourneyProgress } from "../patientJourney/PatientJourneyProgress";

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
  bookedAppointment?: Appointment | null;
  queueEntry?: QueueEntry | null;
  canRegisterPatients?: boolean;
  canBookAppointments: boolean;
  canStartWalkIn?: boolean;
  canAccessQueue?: boolean;
  onBookAppointment: () => void;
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
  bookedAppointment = null,
  queueEntry = null,
  canRegisterPatients = false,
  canBookAppointments,
  canStartWalkIn = false,
  canAccessQueue = false,
  onBookAppointment,
  onSearchModeChange,
  onQueryChange,
  onSearch,
  onSelectPatient
}: ReceptionWorkspaceProps) {
  const canSearch = hasSelectedHospital && !searchLoading && !isWorkflowBusy &&
    (patientSearchMode === "name" ? patientQuery.trim().length >= 2 : patientQuery.trim().length > 0);

  return (
    <section className="section reception-section" id="reception">
      <div className="section-heading"><div><label>RECEPTION</label><h2>Find a registered patient</h2></div></div>
      <PatientJourneyProgress
        activeStep={!selectedPatientId ? "patient" : bookedAppointment || queueEntry ? "queue" : "visit"}
        patientStatus={selectedPatientId ? "selected" : "needed"}
        visitStatus={bookedAppointment ? "appointment-booked" : queueEntry ? "walk-in" : "not-started"}
        queueStatus={queueEntry?.status}
        queueTokenNumber={queueEntry?.tokenNumber}
        helperText={!selectedPatientId
          ? "Start by finding a registered patient. For a new patient, complete the duplicate review and registration first."
          : queueEntry
            ? "The patient has a queue token. Follow the current status in the department Queue."
            : bookedAppointment
              ? "The appointment is booked. Check the patient in when they arrive."
              : "Patient selected. Next, book an appointment or use Queue for a walk-in. An appointment is optional."}
        actions={!selectedPatientId
          ? canRegisterPatients ? [{ label: "Register a new patient", to: "/patient-registration#patient-registration" }] : []
          : [
              ...(canBookAppointments ? [{ label: bookedAppointment ? "Continue appointment and check-in" : "Book an appointment", to: "/appointment-management#appointment-management" }] : []),
              ...(canAccessQueue ? [{ label: queueEntry ? "View department queue" : canStartWalkIn ? "Register a walk-in" : "View department queue", to: "/queue#queue" }] : [])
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
        {hasSearched && patients.length === 0 && <p className="inline-status">No matching patients were found.</p>}
        {canBookAppointments && selectedPatientId && <div className="registration-actions">
          <button type="button" onClick={onBookAppointment} disabled={searchLoading || isWorkflowBusy}>
            Book appointment with selected patient
          </button>
        </div>}
        {patients.length > 0 && <PatientSearchResults
          patients={patients}
          selectedPatientId={selectedPatientId}
          disabled={isWorkflowBusy}
          onSelect={onSelectPatient}
        />}
        {hasSearched && patientTotalPages > 1 && <div className="pagination"><button onClick={() => onSearch(patientPage - 1)} disabled={searchLoading || patientPage <= 1}>Previous</button><span>Page {patientPage} of {patientTotalPages}</span><button onClick={() => onSearch(patientPage + 1)} disabled={searchLoading || patientPage >= patientTotalPages}>Next</button></div>}
      </div>
    </section>
  );
}
