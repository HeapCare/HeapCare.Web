import type { FormEvent } from "react";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { getQueueJourneyStatusGuidance, getQueueJourneyStatusLabel, PatientJourneyProgress } from "../patientJourney/PatientJourneyProgress";
import { AppointmentSlotGrid } from "./AppointmentSlotGrid";
import { getTodayBusinessDate } from "../../utils/businessDate";
import type { Appointment, AppointmentSlot, AvailabilitySession, Department, QueueEntry } from "../../api/heapcare";
export interface AppointmentBookingWorkspaceProps {
  hasSelectedPatient:boolean; canReturnToReception?:boolean; canStartWalkIn?:boolean; canAccessQueue?:boolean; selectedPatientName:string; departments:Department[]; selectedDepartmentId:string; selectedDepartmentName:string;
  departmentsLoading:boolean; departmentsError:string; isWorkflowBusy:boolean; appointmentDate:string; availabilityLoading:boolean; availabilitySearchComplete:boolean; availabilityError:string;
  availabilitySessions:AvailabilitySession[]; selectedSessionId:string; slotsLoading:boolean; slots:AppointmentSlot[]; selectedSlotStart:string;
  selectedSessionTimeZoneId?:string; hospitalTimeZoneId:string; bookedAppointment:Appointment|null; appointmentReason:string; bookingLoading:boolean; bookingError:string;
  checkInLoading:boolean; checkInError:string; queueEntry:QueueEntry|null; onDepartmentChange:(value:string)=>void; onAppointmentDateChange:(value:string)=>void;
  onLoadAvailability:()=>void; onSelectSession:(sessionId:string)=>void; onSelectSlot:(slotStart:string)=>void; onSubmit:(event:FormEvent<HTMLFormElement>)=>void;
  onAppointmentReasonChange:(value:string)=>void; onCheckIn:()=>void;
}
export function AppointmentBookingWorkspace(props:AppointmentBookingWorkspaceProps) {
  const {hasSelectedPatient,canReturnToReception=false,canStartWalkIn=false,canAccessQueue=false,selectedPatientName,departments,selectedDepartmentId,selectedDepartmentName,departmentsLoading,departmentsError,isWorkflowBusy,appointmentDate,availabilityLoading,availabilitySearchComplete,availabilityError,availabilitySessions,selectedSessionId,slotsLoading,slots,selectedSlotStart,selectedSessionTimeZoneId,hospitalTimeZoneId,bookedAppointment,appointmentReason,bookingLoading,bookingError,checkInLoading,checkInError,queueEntry,onDepartmentChange,onAppointmentDateChange,onLoadAvailability,onSelectSession,onSelectSlot,onSubmit,onAppointmentReasonChange,onCheckIn}=props;
  const appointmentCancelled = bookedAppointment?.status.toLowerCase() === "cancelled";
  const activeBookedAppointment = !!bookedAppointment && !appointmentCancelled;

  const availabilityPrerequisite = !hasSelectedPatient
    ? canReturnToReception
      ? "Select a patient in Reception before searching for availability."
      : "This membership cannot access patient search. Ask a hospital administrator for the required patient-read access before scheduling."
    : departmentsLoading
      ? ""
      : departments.length === 0
        ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
        : !selectedDepartmentId
          ? "Choose a department before searching for provider availability."
          : !appointmentDate
            ? "Choose an appointment date before searching for provider availability."
            : "";

  return <section className="section appointment-section" id="appointments">
    <div className="section-heading"><div><label>APPOINTMENTS</label><h2>Book a consultation</h2><p className="helper-text">Select a patient from Reception, then choose a published provider slot.</p></div></div>
    {hasSelectedPatient && selectedPatientName.trim() && (
      <section className="appointment-patient-context" aria-label="Selected patient for appointment booking">
        <span>BOOKING FOR</span>
        <strong>{selectedPatientName}</strong>
      </section>
    )}
    <PatientJourneyProgress
      activeStep={!hasSelectedPatient ? "patient" : queueEntry || activeBookedAppointment ? "queue" : "visit"}
      patientStatus={hasSelectedPatient ? "selected" : "needed"}
      visitStatus={appointmentCancelled ? "cancelled" : bookedAppointment ? "appointment-booked" : queueEntry && !bookedAppointment ? "walk-in" : "not-started"}
      queueStatus={queueEntry?.status}
      queueTokenNumber={queueEntry?.tokenNumber}
      helperText={!hasSelectedPatient
        ? canReturnToReception
          ? "A patient must be selected before scheduling. Return to Reception and find or register the patient first."
          : "This membership cannot access patient search. Ask a hospital administrator to provide the required patient-read access or select an authorized role."
        : queueEntry
          ? getQueueJourneyStatusGuidance(queueEntry.status, canAccessQueue)
          : appointmentCancelled
            ? "The appointment was cancelled. You can choose another available slot or register a walk-in if the patient still needs a visit."
            : bookedAppointment
              ? "The appointment is booked. Check the patient in when they arrive using the action below."
              : "Choose an appointment for a scheduled visit. Walk-ins are also supported and can be added directly from Queue."}
      actions={!hasSelectedPatient && canReturnToReception
        ? [{ label: "Return to Reception", to: "/reception#reception" }]
        : queueEntry
          ? canAccessQueue ? [{ label: "View department queue", to: "/queue#queue" }] : []
          : hasSelectedPatient && appointmentCancelled && canStartWalkIn
            ? [{ label: "Register a walk-in instead", to: "/queue#queue" }]
          : hasSelectedPatient && !activeBookedAppointment && !queueEntry && canStartWalkIn
            ? [{ label: "Use the walk-in queue instead", to: "/queue#queue" }]
            : []}
    />
    <div className="search-panel">
      <div className="appointment-grid">
        <div><label htmlFor="appointment-department">Department</label><select id="appointment-department" value={selectedDepartmentId} onChange={event=>onDepartmentChange(event.target.value)} disabled={departmentsLoading||departments.length===0||isWorkflowBusy}><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}{d.code?" · "+d.code:""}</option>)}</select></div>
        <div><label htmlFor="appointment-date">Appointment date</label><input id="appointment-date" type="date" min={getTodayBusinessDate(hospitalTimeZoneId)} value={appointmentDate} disabled={isWorkflowBusy} onChange={event=>onAppointmentDateChange(event.target.value)} /></div>
      </div>
      {departmentsLoading&&<p className="inline-status" role="status">Loading departments available to your hospital context…</p>}{departmentsError&&<p className="inline-error" role="alert">{departmentsError}</p>}
      {availabilityPrerequisite && <ActionPrerequisiteHint id="appointment-availability-prerequisite">{availabilityPrerequisite}</ActionPrerequisiteHint>}
      <div className="registration-actions"><button type="button" aria-describedby={availabilityPrerequisite ? "appointment-availability-prerequisite" : undefined} onClick={onLoadAvailability} disabled={isWorkflowBusy||availabilityLoading||slotsLoading||!hasSelectedPatient||!selectedDepartmentId||!appointmentDate}>{availabilityLoading?"Finding availability…":"Find available appointments"}</button></div>
      {availabilitySearchComplete&&!availabilityLoading&&availabilitySessions.length===0&&!availabilityError&&<p className="inline-status" role="status">No published provider sessions were found for {selectedDepartmentName || "this department"} on {appointmentDate}. Try another date or department, or ask an authorized appointments administrator to publish availability.</p>}
      {availabilityError&&<p className="inline-error" role="alert">{availabilityError}</p>}
      {availabilitySessions.length>0&&<div className="slot-panel"><label htmlFor="availability-session">Provider availability</label><p className="inline-status" role="status">{availabilitySessions.length} provider session{availabilitySessions.length===1?"":"s"} found.</p><select id="availability-session" value={selectedSessionId} onChange={event=>onSelectSession(event.target.value)} disabled={(isWorkflowBusy&&!slotsLoading)||availabilityLoading}><option value="">Choose a provider session</option>{availabilitySessions.map(session=><option key={session.id} value={session.id}>{session.providerName}{session.providerDesignation ? " · " + session.providerDesignation : ""} · {new Date(session.startsAtUtc).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",timeZone:session.timeZoneId})}–{new Date(session.endsAtUtc).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit",timeZone:session.timeZoneId})}</option>)}</select>
        {slotsLoading&&<p className="inline-status" role="status">Loading available slots…</p>}{selectedSessionId&&!slotsLoading&&slots.length===0&&<p className="inline-status" role="status">No slots are available in this session.</p>}
        {selectedSessionId&&slots.length>0&&!slotsLoading&&<p className="inline-status" role="status">{slots.length} slots loaded; {slots.filter(slot=>slot.isAvailable).length} available.</p>}{slots.length>0&&<AppointmentSlotGrid slots={slots} selectedSlotStart={selectedSlotStart} timeZoneId={selectedSessionTimeZoneId} disabled={isWorkflowBusy||activeBookedAppointment} onSelect={onSelectSlot}/>}
      </div>}
      {selectedSlotStart&&<form onSubmit={onSubmit} className="booking-review"><div className="review-summary"><strong>Review appointment</strong><span>{selectedPatientName} · {selectedDepartmentName}</span><span>{new Date(selectedSlotStart).toLocaleString([],{dateStyle:"medium",timeStyle:"short",timeZone:selectedSessionTimeZoneId})} ({selectedSessionTimeZoneId})</span></div>
        <label htmlFor="appointment-reason">Visit reason (optional)</label><input id="appointment-reason" maxLength={250} value={appointmentReason} onChange={event=>onAppointmentReasonChange(event.target.value)} placeholder="e.g. Follow-up"/>
        <div className="registration-actions"><button type="submit" disabled={bookingLoading||activeBookedAppointment}>{bookingLoading?"Confirming booking…":activeBookedAppointment?"Appointment confirmed":"Confirm appointment"}</button></div>
      </form>}
      {bookingError&&<p className="inline-error" role="alert">{bookingError}</p>}
      {appointmentCancelled && bookedAppointment && <div className="arrival-success" role="status"><div><strong>Appointment cancelled</strong><span>Reference {bookedAppointment.id.slice(0,8)} · {bookedAppointment.status}</span><span>Search for another slot or register a walk-in when appropriate.</span></div></div>}
      {bookedAppointment && !appointmentCancelled && <div className="arrival-success" role="status"><div><strong>Appointment confirmed</strong><span>Reference {bookedAppointment.id.slice(0,8)} · {bookedAppointment.status}</span></div><button type="button" onClick={onCheckIn} disabled={checkInLoading||!!queueEntry}>{checkInLoading?"Checking in…":queueEntry?"Checked in":"Check in patient"}</button></div>}
      {checkInError&&<p className="inline-error" role="alert">{checkInError}</p>}
      {queueEntry&&<div className="token-card" role="status"><small>QUEUE TOKEN</small><strong>{queueEntry.tokenNumber.toString().padStart(2,"0")}</strong><span>Last recorded: {getQueueJourneyStatusLabel(queueEntry.status)} · {queueEntry.queueDateLocal}</span></div>}
    </div>
  </section>;
}
