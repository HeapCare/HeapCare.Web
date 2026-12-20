import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { QueueEntry, Department } from "../../api/heapcare";
import { QueueWorkspace } from "./QueueWorkspace";
const department:Department={id:"department-1",hospitalId:"hospital-1",name:"Medicine",code:"MED"};
const queueEntry:QueueEntry={id:"queue-1",hospitalId:"hospital-1",departmentId:department.id,queueDateLocal:"2026-11-27",tokenNumber:1,status:"Waiting",checkedInAtUtc:"2026-11-27T04:00:00Z",calledAtUtc:null,startedAtUtc:null,completedAtUtc:null};
function renderWorkspace(overrides:Partial<ComponentProps<typeof QueueWorkspace>>={}) {
  const props:ComponentProps<typeof QueueWorkspace>={hasSelectedPatient:true,canReturnToReception:false,canCheckInAppointment:false,selectedPatientName:"Asha Patil",selectedDepartmentName:department.name,selectedDepartmentId:department.id,departments:[department],departmentsLoading:false,isWorkflowBusy:false,isActive:false,hospitalTimeZone:"Asia/Kolkata",walkInLoading:false,walkInError:"",queueEntry:null,bookedAppointment:null,queueDate:"2026-11-27",queueLoading:false,queueLoadingMore:false,queueSearchComplete:false,queueError:"",queuePage:1,queueTotalCount:0,queueTotalPages:0,canManageQueue:true,canReadQueue:true,queueEntries:[],queueActionReason:"",queueActionError:"",queueActionLoadingId:null,onHospitalTimeZoneChange:vi.fn(),onWalkIn:vi.fn(),onDepartmentChange:vi.fn(),onQueueDateChange:vi.fn(),onLoadQueue:vi.fn(),onLoadMoreQueue:vi.fn(),onQueueActionReasonChange:vi.fn(),onQueueAction:vi.fn(),...overrides};
  return {...render(<MemoryRouter><QueueWorkspace {...props}/></MemoryRouter>),props};
}
describe("QueueWorkspace",()=>{
  it("explains that walk-ins do not require appointments and offers Reception when no patient is selected", () => {
    renderWorkspace({ hasSelectedPatient: false, canReturnToReception: true });
    expect(screen.getByText(/Choose a patient in Reception before adding a walk-in to the department queue/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Return to Reception" })).toHaveAttribute("href", "/reception#reception");
  });

  it("does not require a patient selection merely to review a read-only queue", () => {
    renderWorkspace({
      hasSelectedPatient: false,
      canManageQueue: false,
      canReadQueue: true,
      canReturnToReception: true
    });
    const queueGuidance = screen.getByText("Choose the department and date below to review the queue. A patient does not need to be selected for queue review.");
    expect(queueGuidance).toHaveAttribute("role", "status");
    expect(screen.queryByRole("region", { name: "Outpatient patient journey" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Return to Reception" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add to queue" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh queue" })).toBeInTheDocument();
  });

  it("explains when a queue manager lacks the patient access required for walk-ins", () => {
    renderWorkspace({ hasSelectedPatient: false, canManageQueue: true, canReturnToReception: false });
    expect(screen.getAllByText(/cannot access patient search/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Return to Reception" })).not.toBeInTheDocument();
  });

  it("requires a patient and department before adding a walk-in",()=>{
    const {rerender,props}=renderWorkspace({hasSelectedPatient:false});
    expect(screen.getByRole("button",{name:"Add to queue"})).toBeDisabled();
    rerender(<MemoryRouter><QueueWorkspace {...props} hasSelectedPatient={true} /></MemoryRouter>);
    expect(screen.getByRole("button",{name:"Add to queue"})).toBeEnabled();
  });
  it("explains patient and Department prerequisites before walk-in and queue actions", () => {
    const { rerender, props } = renderWorkspace({ hasSelectedPatient: false, canReturnToReception: true });
    expect(screen.getByText("Select a patient in Reception before adding a walk-in to the queue.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add to queue" })).toHaveAttribute("aria-describedby", "walkin-prerequisite");

    rerender(<MemoryRouter><QueueWorkspace {...props} hasSelectedPatient={true} selectedDepartmentId="" selectedDepartmentName=""  /></MemoryRouter>);
    expect(screen.getAllByText("Choose a department before adding the patient to the queue.").length).toBeGreaterThan(0);
    expect(screen.getByText("Choose a department before refreshing the queue.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh queue" })).toHaveAttribute("aria-describedby", "queue-refresh-prerequisite");
  });

  it("does not report missing Department while the list is loading", () => {
    renderWorkspace({ selectedDepartmentId: "", selectedDepartmentName: "", departments: [], departmentsLoading: true });
    expect(screen.queryByText(/No departments are available in this hospital context/)).not.toBeInTheDocument();
    expect(screen.queryByText("Choose a department before refreshing the queue.")).not.toBeInTheDocument();
  });
  it("shows the loaded queue count and exposes older pages when the API reports more entries", () => {
    const onLoadMoreQueue = vi.fn();
    renderWorkspace({
      queueEntries: [queueEntry],
      queueSearchComplete: true,
      queuePage: 1,
      queueTotalCount: 51,
      queueTotalPages: 2,
      onLoadMoreQueue
    });

    expect(screen.getByText("Showing 1 of 51 queue entries · Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load more queue entries" }));
    expect(onLoadMoreQueue).toHaveBeenCalledTimes(1);
  });

  it("announces older queue loading and disables repeated page requests", () => {
    renderWorkspace({
      queueEntries: [queueEntry],
      queueSearchComplete: true,
      queueLoading: true,
      queueLoadingMore: true,
      queuePage: 1,
      queueTotalCount: 51,
      queueTotalPages: 2
    });

    expect(screen.getByRole("button", { name: "Loading older queue entries…" })).toBeDisabled();
  });

  it("shows a successful empty result only after the current department/date query completes", () => {
    const { rerender, props } = renderWorkspace();

    expect(screen.queryByText(/No queue entries were found/)).not.toBeInTheDocument();

    rerender(<MemoryRouter><QueueWorkspace {...props} queueSearchComplete={true} /></MemoryRouter>);
    const emptyState = screen.getByText("No queue entries were found for Medicine on 2026-11-27. Refresh the queue or choose another date or department.");
    expect(emptyState).toHaveAttribute("role", "status");
  });

  it("does not show the empty result while the queue is loading", () => {
    renderWorkspace({ queueLoading: true, queueSearchComplete: false });

    expect(screen.getByRole("button", { name: "Refreshing queue…" })).toBeDisabled();
    expect(screen.queryByText(/No queue entries were found/)).not.toBeInTheDocument();
  });

  it("keeps a failed queue request as an error instead of an empty result", () => {
    renderWorkspace({
      queueSearchComplete: false,
      queueError: "The queue service is temporarily unavailable."
    });

    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
    expect(screen.queryByText(/No queue entries were found/)).not.toBeInTheDocument();
  });

  it("does not imply the queue is empty before a department is selected", () => {
    renderWorkspace({ selectedDepartmentId: "", selectedDepartmentName: "", queueSearchComplete: false });

    expect(screen.getByText("Choose a department before refreshing the queue.")).toBeInTheDocument();
    expect(screen.queryByText(/No queue entries were found/)).not.toBeInTheDocument();
  });

  it("auto-loads on opening Queue and when the selected Department or date changes",()=>{
    const {rerender,props}=renderWorkspace({isActive:false});
    expect(props.onLoadQueue).not.toHaveBeenCalled();

    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={true} /></MemoryRouter>);
    expect(props.onLoadQueue).toHaveBeenCalledTimes(1);

    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={true} queueDate="2026-11-28" /></MemoryRouter>);
    expect(props.onLoadQueue).toHaveBeenCalledTimes(2);

    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={false} /></MemoryRouter>);
    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={true} /></MemoryRouter>);
    expect(props.onLoadQueue).toHaveBeenCalledTimes(3);
  });
  it("does not repeat the auto-load when queue loading toggles the global workflow-busy state",()=>{
    const {rerender,props}=renderWorkspace({isActive:true,isWorkflowBusy:false,queueLoading:false});
    expect(props.onLoadQueue).toHaveBeenCalledTimes(1);

    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={true} isWorkflowBusy={true} queueLoading={true} /></MemoryRouter>);
    rerender(<MemoryRouter><QueueWorkspace {...props} isActive={true} isWorkflowBusy={false} queueLoading={false} /></MemoryRouter>);

    expect(props.onLoadQueue).toHaveBeenCalledTimes(1);
  });

  it("does not auto-load without read permission or a valid Department context",()=>{
    const {rerender,props}=renderWorkspace({isActive:true,canReadQueue:false});
    expect(props.onLoadQueue).not.toHaveBeenCalled();
    rerender(<MemoryRouter><QueueWorkspace {...props} canReadQueue={true} selectedDepartmentId="" /></MemoryRouter>);
    expect(props.onLoadQueue).not.toHaveBeenCalled();
  });

  it("does not suggest appointment check-in to a queue-only membership", () => {
    renderWorkspace({
      bookedAppointment: {
        id: "appointment-1",
        hospitalId: "hospital-1",
        departmentId: department.id,
        patientId: "patient-1",
        providerStaffId: "staff-1",
        availabilitySessionId: "session-1",
        slotStartsAtUtc: "2026-11-27T04:00:00Z",
        slotEndsAtUtc: "2026-11-27T04:30:00Z",
        status: "Booked",
        reason: null,
        createdAtUtc: "2026-11-26T00:00:00Z",
        rescheduledFromAppointmentId: null
      },
      canCheckInAppointment: false
    });
    expect(screen.getByText(/check-in is not assigned to this membership/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Return to appointment check-in" })).not.toBeInTheDocument();
  });

  it("does not present a cancelled appointment as booked or offer check-in", () => {
    renderWorkspace({
      bookedAppointment: {
        id: "appointment-1",
        hospitalId: "hospital-1",
        departmentId: department.id,
        patientId: "patient-1",
        providerStaffId: "staff-1",
        availabilitySessionId: "session-1",
        slotStartsAtUtc: "2026-11-27T04:00:00Z",
        slotEndsAtUtc: "2026-11-27T04:30:00Z",
        status: "Cancelled",
        reason: null,
        createdAtUtc: "2026-11-26T00:00:00Z",
        rescheduledFromAppointmentId: null
      },
      canCheckInAppointment: true
    });

    expect(screen.getByText(/The appointment was cancelled/)).toBeInTheDocument();
    expect(screen.getByText("Appointment cancelled")).toBeInTheDocument();
    expect(screen.queryByText(/An appointment is already booked/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Book another appointment" })).toHaveAttribute("href", "/appointment-management#appointment-management");
    expect(screen.getByRole("button", { name: "Add to queue" })).toBeEnabled();
  });

  it("loads queue and gates cancellation on an explicit reason",()=>{
    const {props}=renderWorkspace({queueEntries:[queueEntry]});
    fireEvent.click(screen.getByRole("button",{name:"Refresh queue"}));
    expect(props.onLoadQueue).toHaveBeenCalled();
    expect(screen.getByLabelText("Reason for cancellation or no-show (required for those actions)")).toBeInTheDocument();
    expect(screen.getByRole("button",{name:"Cancel"})).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for cancellation or no-show (required for those actions)"),{target:{value:"Patient request"}});
    expect(props.onQueueActionReasonChange).toHaveBeenCalledWith("Patient request");
  });
  it.each([
    ["Waiting", "The last recorded queue status is Waiting."],
    ["InProgress", "The last recorded queue status is In progress."],
    ["Completed", "The last recorded queue status is Completed. Refresh the department queue"],
    ["Cancelled", "The last recorded queue status is Cancelled. This entry is no longer active."],
    ["NoShow", "The last recorded queue status is No-show. This entry is no longer active."]
  ])("explains the last recorded %s status in Queue", (status, guidance) => {
    renderWorkspace({ queueEntry: { ...queueEntry, status } });
    expect(screen.getByText(guidance, { exact: false })).toBeInTheDocument();
    const journey = screen.getByRole("region", { name: "Outpatient patient journey" });
    expect(within(journey).getByText(new RegExp(`Token 01 · Last recorded: ${status === "InProgress" ? "In progress" : status === "NoShow" ? "No-show" : status}`))).toBeInTheDocument();
  });

  it("shows the walk-in token card when a walk-in queue entry is present without an active booking",()=>{
    renderWorkspace({queueEntry});
    expect(screen.getByText("WALK-IN QUEUE TOKEN")).toBeInTheDocument();
    expect(screen.getByText("01")).toBeInTheDocument();
    expect(screen.getByText("Last recorded: Waiting · 2026-11-27")).toBeInTheDocument();
  });
});
