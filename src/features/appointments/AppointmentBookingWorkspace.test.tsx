import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Appointment, AppointmentSlot, AvailabilitySession, Department, QueueEntry } from "../../api/heapcare";
import { AppointmentBookingWorkspace } from "./AppointmentBookingWorkspace";
const department:Department={id:"department-1",hospitalId:"hospital-1",name:"Medicine",code:"MED"};
const session:AvailabilitySession={id:"session-1",hospitalId:"hospital-1",departmentId:department.id,providerStaffId:"staff-1",providerName:"Asha Patil",providerDesignation:"Consultant",localDate:"2026-11-28",startsAtUtc:"2026-11-28T04:00:00Z",endsAtUtc:"2026-11-28T06:00:00Z",slotDurationMinutes:30,timeZoneId:"Asia/Kolkata",createdAtUtc:"2026-11-27T00:00:00Z"};
const slot:AppointmentSlot={startsAtUtc:"2026-11-28T04:00:00Z",endsAtUtc:"2026-11-28T04:30:00Z",isAvailable:true};
const appointment:Appointment={id:"appointment-1",hospitalId:"hospital-1",departmentId:department.id,patientId:"patient-1",providerStaffId:"staff-1",availabilitySessionId:session.id,slotStartsAtUtc:slot.startsAtUtc,slotEndsAtUtc:slot.endsAtUtc,status:"Booked",reason:null,createdAtUtc:"2026-11-27T00:00:00Z",rescheduledFromAppointmentId:null};
const queueEntry:QueueEntry={id:"queue-1",hospitalId:"hospital-1",departmentId:department.id,queueDateLocal:"2026-11-28",tokenNumber:1,status:"Waiting",checkedInAtUtc:"2026-11-28T04:00:00Z",calledAtUtc:null,startedAtUtc:null,completedAtUtc:null};
function renderWorkspace(overrides:Partial<ComponentProps<typeof AppointmentBookingWorkspace>>={}) {
  const props:ComponentProps<typeof AppointmentBookingWorkspace>={hasSelectedPatient:true,canReturnToReception:false,canStartWalkIn:false,selectedPatientName:"Asha Patil",hospitalTimeZoneId:"Asia/Kolkata",departments:[department],selectedDepartmentId:department.id,selectedDepartmentName:department.name,departmentsLoading:false,departmentsError:"",isWorkflowBusy:false,appointmentDate:"2026-11-28",availabilityLoading:false,availabilitySearchComplete:false,availabilityError:"",availabilitySessions:[],selectedSessionId:"",slotsLoading:false,slots:[],selectedSlotStart:"",bookedAppointment:null,appointmentReason:"",bookingLoading:false,bookingError:"",checkInLoading:false,checkInError:"",queueEntry:null,onDepartmentChange:vi.fn(),onAppointmentDateChange:vi.fn(),onLoadAvailability:vi.fn(),onSelectSession:vi.fn(),onSelectSlot:vi.fn(),onSubmit:vi.fn(event=>event.preventDefault()),onAppointmentReasonChange:vi.fn(),onCheckIn:vi.fn(),...overrides};
  return {...render(<MemoryRouter><AppointmentBookingWorkspace {...props}/></MemoryRouter>),props};
}
describe("AppointmentBookingWorkspace",()=>{
  it("directs users back to Reception when no patient is selected", () => {
    renderWorkspace({ hasSelectedPatient: false, canReturnToReception: true });
    expect(screen.getByRole("link", { name: "Return to Reception" })).toHaveAttribute("href", "/reception#reception");
    expect(screen.getByText("A patient must be selected before scheduling. Return to Reception and find or register the patient first.")).toBeInTheDocument();
  });

  it("does not direct users to Reception when this membership lacks patient-read access", () => {
    renderWorkspace({ hasSelectedPatient: false, canReturnToReception: false });
    expect(screen.getAllByText(/This membership cannot access patient search/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: "Return to Reception" })).not.toBeInTheDocument();
  });

  it("uses the hospital-local business date as the earliest appointment date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
    try {
      renderWorkspace({ hospitalTimeZoneId: "Asia/Kolkata" });
      expect(screen.getByLabelText("Appointment date")).toHaveAttribute("min", "2026-12-03");
    } finally {
      vi.useRealTimers();
    }
  });

  it("requires patient, department and date before loading availability",()=>{
    const {rerender,props}=renderWorkspace({hasSelectedPatient:false});
    expect(screen.getByRole("button",{name:"Find available appointments"})).toBeDisabled();
    rerender(<MemoryRouter><AppointmentBookingWorkspace {...props} hasSelectedPatient={true} /></MemoryRouter>);
    expect(screen.getByRole("button",{name:"Find available appointments"})).toBeEnabled();
  });
  it("explains the missing patient or Department prerequisite before searching availability", () => {
    const { rerender, props } = renderWorkspace({ hasSelectedPatient: false, canReturnToReception: true });
    expect(screen.getByText("Select a patient in Reception before searching for availability.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Find available appointments" })).toHaveAttribute("aria-describedby", "appointment-availability-prerequisite");

    rerender(<MemoryRouter><AppointmentBookingWorkspace {...props} hasSelectedPatient={true} selectedDepartmentId=""  /></MemoryRouter>);
    expect(screen.getByText("Choose a department before searching for provider availability.")).toBeInTheDocument();
  });

  it("delegates availability search and provider session selection",()=>{
    const {props}=renderWorkspace({availabilitySessions:[session]});
    expect(screen.getByRole("option",{name:/Asha Patil · Consultant ·/})).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button",{name:"Find available appointments"}));
    expect(props.onLoadAvailability).toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Provider availability"),{target:{value:session.id}});
    expect(props.onSelectSession).toHaveBeenCalledWith(session.id);
  });

  it("keeps provider-session switching available while slot results are loading", () => {
    renderWorkspace({ availabilitySessions: [session], isWorkflowBusy: true, slotsLoading: true });

    expect(screen.getByRole("button", { name: "Find available appointments" })).toBeDisabled();
    expect(screen.getByLabelText("Provider availability")).toBeEnabled();
  });

  it("disables provider-session changes while another workflow request is active", () => {
    renderWorkspace({ availabilitySessions: [session], isWorkflowBusy: true, slotsLoading: false });

    expect(screen.getByLabelText("Provider availability")).toBeDisabled();
  });
  it("shows a clear status empty state after a successful search finds no published provider sessions", () => {
    renderWorkspace({ availabilitySearchComplete: true });

    const emptyState = screen.getByText(/No published provider sessions were found for Medicine on 2026-11-28/);
    expect(emptyState).toHaveAttribute("role", "status");
    expect(emptyState).toHaveTextContent("Try another date or department");
    expect(emptyState).toHaveTextContent("authorized appointments administrator");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the pending search state distinct from a completed empty result", () => {
    renderWorkspace({ availabilityLoading: true, availabilitySearchComplete: false });

    expect(screen.getByRole("button", { name: "Finding availability…" })).toBeDisabled();
    expect(screen.queryByText(/No published provider sessions were found/)).not.toBeInTheDocument();
  });

  it("does not show the no-availability empty state before a search completes", () => {
    renderWorkspace({ availabilitySearchComplete: false });

    expect(screen.queryByText(/No published provider sessions were found/)).not.toBeInTheDocument();
  });

  it("keeps a failed availability request as an error instead of an empty result", () => {
    renderWorkspace({
      availabilitySearchComplete: false,
      availabilityError: "The availability service is temporarily unavailable."
    });

    expect(screen.getByRole("alert")).toHaveTextContent("temporarily unavailable");
    expect(screen.queryByText(/No published provider sessions were found/)).not.toBeInTheDocument();
  });

  it("announces the provider session and available slot counts",()=>{
    const unavailableSlot:AppointmentSlot={...slot,startsAtUtc:"2026-11-28T04:30:00Z",endsAtUtc:"2026-11-28T05:00:00Z",isAvailable:false};
    renderWorkspace({availabilitySessions:[session],selectedSessionId:session.id,slots:[slot,unavailableSlot]});
    expect(screen.getByText("1 provider session found.")).toHaveAttribute("role","status");
    expect(screen.getByText("2 slots loaded; 1 available.")).toHaveAttribute("role","status");
  });
  it("shows a cancelled appointment as stopped and permits a replacement booking", () => {
    renderWorkspace({
      canStartWalkIn: true,
      availabilitySessions: [session],
      selectedSessionId: session.id,
      slots: [slot],
      selectedSlotStart: slot.startsAtUtc,
      selectedSessionTimeZoneId: session.timeZoneId,
      bookedAppointment: { ...appointment, status: "Cancelled" }
    });

    const visitStep = screen.getByText("Appointment or walk-in").closest("li");
    expect(visitStep).toHaveClass("patient-journey-step-stopped");
    expect(visitStep).not.toHaveAttribute("aria-current");
    const cancellationBanner = screen.getByText(/Search for another slot or register a walk-in/).closest(".arrival-success");
    expect(cancellationBanner).toHaveTextContent("Appointment cancelled");
    expect(screen.queryByText("Appointment confirmed")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Confirm appointment" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Register a walk-in instead" })).toHaveAttribute("href", "/queue#queue");
  });

  it("keeps the selected patient visible while reviewing appointment availability", () => {
    renderWorkspace({ availabilitySessions: [session] });

    const patientContext = screen.getByRole("region", { name: "Selected patient for appointment booking" });
    expect(patientContext).toHaveTextContent("BOOKING FOR");
    expect(patientContext).toHaveTextContent("Asha Patil");
    expect(screen.getByRole("button", { name: "Find available appointments" })).toBeEnabled();
  });

  it("does not render patient identity in booking when patient context is not authorized", () => {
    renderWorkspace({
      hasSelectedPatient: false,
      canReturnToReception: false,
      selectedPatientName: "Asha Patil"
    });

    expect(screen.queryByRole("region", { name: "Selected patient for appointment booking" })).not.toBeInTheDocument();
    expect(screen.queryByText("Asha Patil")).not.toBeInTheDocument();
  });

  it("labels checked-in queue state as last recorded and links to the queue only when permitted", () => {
    renderWorkspace({ bookedAppointment: appointment, queueEntry, canAccessQueue: true });

    expect(screen.getByText("The last recorded queue status is Waiting. Open the department queue to refresh its current status before taking the next action.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View department queue" })).toHaveAttribute("href", "/queue#queue");
    expect(screen.getByText("Last recorded: Waiting · 2026-11-28")).toBeInTheDocument();
    expect(screen.queryByText(/Follow the live status/)).not.toBeInTheDocument();
  });

  it.each([
    ["Cancelled", "Cancelled"],
    ["NoShow", "No-show"]
  ])("explains a stopped %s queue entry without implying it is still active or linking to an unauthorized queue", (status, label) => {
    renderWorkspace({
      bookedAppointment: appointment,
      queueEntry: { ...queueEntry, status },
      canAccessQueue: false
    });

    const queueStep = screen.getByText("Arrival and queue").closest("li");
    expect(queueStep).toHaveClass("patient-journey-step-stopped");
    expect(screen.getByText(new RegExp(`The last recorded queue status is ${label}\\. This entry is no longer active\\. Ask staff with department-queue access`))).toBeInTheDocument();
    expect(screen.getByText(`Last recorded: ${label} · 2026-11-28`)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "View department queue" })).not.toBeInTheDocument();
  });

  it("keeps check-in disabled after the appointment has already been checked in",()=>{
    renderWorkspace({availabilitySessions:[session],selectedSessionId:session.id,slots:[slot],selectedSlotStart:slot.startsAtUtc,selectedSessionTimeZoneId:session.timeZoneId,bookedAppointment:appointment,queueEntry});
    expect(screen.getByRole("button",{name:"Checked in"})).toBeDisabled();
  });
});
