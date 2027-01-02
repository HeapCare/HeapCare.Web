import { useEffect, useRef } from "react";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { getQueueJourneyStatusGuidance, getQueueJourneyStatusLabel, PatientJourneyProgress } from "../patientJourney/PatientJourneyProgress";
import { QueueEntryRow } from "./QueueEntryRow";
import type { Appointment, Department, QueueAction, QueueEntry } from "../../api/heapcare";
export interface QueueWorkspaceProps {
  hasSelectedPatient:boolean; canReturnToReception?:boolean; canCheckInAppointment?:boolean; selectedPatientName:string; selectedDepartmentName:string; selectedDepartmentId:string; departments:Department[]; departmentsLoading:boolean; isWorkflowBusy:boolean; isActive:boolean;
  hospitalTimeZone:string; walkInLoading:boolean; walkInError:string; queueEntry:QueueEntry|null; bookedAppointment:Appointment|null; queueDate:string;
  queueLoading:boolean; queueLoadingMore:boolean; queueSearchComplete:boolean; queueError:string; queuePage:number; queueTotalCount:number; queueTotalPages:number;
  canManageQueue:boolean; canReadQueue:boolean; queueEntries:QueueEntry[]; queueActionReason:string; queueActionError:string;
  queueActionLoadingId:string|null; canOpenConsultation?:boolean; onHospitalTimeZoneChange:(value:string)=>void; onWalkIn:()=>void; onDepartmentChange:(value:string)=>void;
  onQueueDateChange:(value:string)=>void; onLoadQueue:()=>void; onLoadMoreQueue:()=>void; onQueueActionReasonChange:(value:string)=>void; onQueueAction:(entry:QueueEntry,action:QueueAction)=>void; onOpenConsultation?:(entry:QueueEntry)=>void;
}
export function QueueWorkspace(props:QueueWorkspaceProps) {
  const {hasSelectedPatient,canReturnToReception=false,canCheckInAppointment=false,selectedPatientName,selectedDepartmentName,selectedDepartmentId,departments,departmentsLoading,isActive,hospitalTimeZone,walkInLoading,walkInError,queueEntry,bookedAppointment,queueDate,queueLoading,queueLoadingMore,queueSearchComplete,queueError,queuePage,queueTotalCount,queueTotalPages,canManageQueue,canReadQueue,queueEntries,queueActionReason,queueActionError,queueActionLoadingId,canOpenConsultation=false,onWalkIn,onDepartmentChange,onQueueDateChange,onLoadQueue,onLoadMoreQueue,onQueueActionReasonChange,onQueueAction,onOpenConsultation}=props;
  const appointmentCancelled = bookedAppointment?.status.toLowerCase() === "cancelled";
  const walkInPrerequisite = !hasSelectedPatient
    ? canReturnToReception
      ? "Select a patient in Reception before adding a walk-in to the queue."
      : "This membership cannot access patient search. Ask a hospital administrator for the required patient-read access before adding a walk-in."
    : departmentsLoading
      ? ""
      : !selectedDepartmentId
        ? departments.length === 0
        ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
        : "Choose a department before adding the patient to the queue."
      : "";
  const queueRefreshPrerequisite = departmentsLoading
    ? ""
    : !selectedDepartmentId
      ? departments.length === 0
      ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
      : "Choose a department before refreshing the queue."
    : "";
    const lastAutoLoadContext=useRef("");
  useEffect(()=>{
    if(!isActive){
      lastAutoLoadContext.current="";
      return;
    }
    if(!canReadQueue||!selectedDepartmentId||!queueDate){
      lastAutoLoadContext.current="";
      return;
    }
    // A load toggles isWorkflowBusy/queueLoading. Do not clear the context
    // for that transient state, otherwise the completion render immediately
    // schedules another load and the idle queue tab loops indefinitely.
    const contextKey=`${selectedDepartmentId}:${queueDate}`;
    if(lastAutoLoadContext.current===contextKey)return;
    lastAutoLoadContext.current=contextKey;
    onLoadQueue();
  },[isActive,canReadQueue,selectedDepartmentId,queueDate,onLoadQueue]);
  return <>
    {canReadQueue && !canManageQueue && !hasSelectedPatient && (
      <p className="helper-text queue-review-guidance" role="status">
        Choose the department and date below to review the queue. A patient does not need to be selected for queue review.
      </p>
    )}
    {(canManageQueue || (canReadQueue && hasSelectedPatient)) && <PatientJourneyProgress
      activeStep={!hasSelectedPatient ? "patient" : "queue"}
      patientStatus={hasSelectedPatient ? "selected" : "needed"}
      visitStatus={appointmentCancelled ? "cancelled" : bookedAppointment ? "appointment-booked" : queueEntry && !bookedAppointment ? "walk-in" : "not-started"}
      queueStatus={queueEntry?.status}
      queueTokenNumber={queueEntry?.tokenNumber}
      helperText={!hasSelectedPatient
        ? canManageQueue
          ? canReturnToReception
            ? "Choose a patient in Reception before adding a walk-in to the department queue. Viewing the queue itself does not require a patient selection."
            : "This membership can manage queue entries but cannot access patient search. Ask a hospital administrator for the required patient-read access before adding a walk-in."
          : "Choose the department and date below to review the queue. A patient does not need to be selected for queue review."
        : queueEntry
          ? getQueueJourneyStatusGuidance(queueEntry.status)
          : appointmentCancelled
            ? "The appointment was cancelled. Confirm the patient still needs a visit, then register a walk-in below when appropriate."
            : bookedAppointment
              ? canCheckInAppointment
                ? "An appointment is already booked. Return to Appointments to check the patient in when they arrive."
                : "An appointment is already booked, but check-in is not assigned to this membership. Ask an authorized appointments user to complete arrival check-in."
              : canManageQueue
              ? `Walk-ins do not need an appointment. Add ${selectedPatientName} below to create a queue entry.`
              : "Choose the department and date below to review the live queue. Walk-in registration is not assigned to this membership."}
      actions={!hasSelectedPatient && canManageQueue && canReturnToReception
        ? [{ label: "Return to Reception", to: "/reception#reception" }]
        : hasSelectedPatient && appointmentCancelled && !queueEntry && canCheckInAppointment
          ? [{ label: "Book another appointment", to: "/appointment-management#appointment-management" }]
          : hasSelectedPatient && bookedAppointment && !queueEntry && canCheckInAppointment
            ? [{ label: "Return to appointment check-in", to: "/appointment-management#appointment-management" }]
            : []}
    />}
    {canManageQueue&&<section className="section walkin-section"><div className="section-heading"><div><label>WALK-IN ARRIVAL</label><h2>Register a walk-in</h2><p className="helper-text">Walk-ins are registered directly into the department queue. The API assigns the token.</p></div></div>
      <div className="search-panel walkin-panel">
        <div className="walkin-action"><div><strong>{selectedDepartmentName||"Choose a department above"}</strong><small className="helper-text">Uses clinic time zone ({hospitalTimeZone || "Asia/Kolkata"})</small></div><button type="button" aria-describedby={walkInPrerequisite && !queueEntry ? "walkin-prerequisite" : undefined} onClick={onWalkIn} disabled={!hasSelectedPatient||!selectedDepartmentId||walkInLoading||!!queueEntry}>{walkInLoading?"Registering…":queueEntry?"Added to queue":"Add to queue"}</button></div>{walkInPrerequisite && !queueEntry && <ActionPrerequisiteHint id="walkin-prerequisite">{walkInPrerequisite}</ActionPrerequisiteHint>}
        {walkInError&&<p className="inline-error" role="alert">{walkInError}</p>}{queueEntry&&!bookedAppointment&&<div className="token-card" role="status"><small>WALK-IN QUEUE TOKEN</small><strong>{queueEntry.tokenNumber.toString().padStart(2,"0")}</strong><span>Last recorded: {getQueueJourneyStatusLabel(queueEntry.status)} · {queueEntry.queueDateLocal}</span></div>}
      </div>
    </section>}
    {canReadQueue&&<section className="section queue-section" id="queue"><div className="section-heading"><div><label>LIVE OPERATIONS</label><h2>Department queue</h2></div></div>
      <div className="search-panel"><div className="appointment-grid"><div><label htmlFor="queue-department">Department</label><select id="queue-department" value={selectedDepartmentId} disabled={props.isWorkflowBusy} onChange={event=>onDepartmentChange(event.target.value)}><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></div><div><label htmlFor="queue-date">Queue date</label><input id="queue-date" type="date" value={queueDate} disabled={props.isWorkflowBusy} onChange={event=>onQueueDateChange(event.target.value)}/></div></div>
        {queueRefreshPrerequisite && <ActionPrerequisiteHint id="queue-refresh-prerequisite">{queueRefreshPrerequisite}</ActionPrerequisiteHint>}<div className="registration-actions"><button type="button" aria-describedby={queueRefreshPrerequisite ? "queue-refresh-prerequisite" : undefined} onClick={onLoadQueue} disabled={!selectedDepartmentId||queueLoading}>{queueLoading?"Refreshing queue…":"Refresh queue"}</button></div>
        {queueError&&<p className="inline-error" role="alert">{queueError}</p>}
        {canManageQueue&&queueEntries.some(entry=>entry.status==="Waiting"||entry.status==="Called")&&<div className="queue-reason-field"><label htmlFor="queue-action-reason">Reason for cancellation or no-show (required for those actions)</label><input id="queue-action-reason" value={queueActionReason} maxLength={250} onChange={event=>onQueueActionReasonChange(event.target.value)} placeholder="e.g. Patient confirmed cancellation"/></div>}
        {queueActionError&&<p className="inline-error" role="alert">{queueActionError}</p>}
        {queueSearchComplete && queueTotalCount > 0 && <p className="result-count" role="status" aria-live="polite" aria-atomic="true">
          Showing {queueEntries.length} of {queueTotalCount} queue entries · Page {queuePage} of {Math.max(1, queueTotalPages || 1)}
        </p>}
        {queueEntries.length>0?<div className="queue-list">{queueEntries.map(entry=><QueueEntryRow key={entry.id} entry={entry} canManageQueue={canManageQueue} actionBusy={!!queueActionLoadingId} saving={queueActionLoadingId===entry.id} cancellationReasonProvided={!!queueActionReason.trim()} onAction={onQueueAction} onOpenConsultation={canOpenConsultation && onOpenConsultation ? onOpenConsultation : undefined}/>)}</div>:queueSearchComplete&&!queueLoading&&!queueError&&<p className="inline-status" role="status">No queue entries were found for {selectedDepartmentName} on {queueDate}. Refresh the queue or choose another date or department.</p>}
        {queuePage < queueTotalPages && queueSearchComplete && <div className="pagination" aria-live="polite">
          <small>Page {queuePage} of {Math.max(1, queueTotalPages || 1)}</small>
          <button type="button" onClick={onLoadMoreQueue} disabled={queueLoading || queueLoadingMore}>
            {queueLoadingMore ? "Loading older queue entries…" : "Load more queue entries"}
          </button>
        </div>}
      </div>
    </section>}
  </>;
}
