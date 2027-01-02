import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ActionPrerequisiteHint } from "../../components/ActionPrerequisiteHint";
import { getTodayBusinessDate } from "../../utils/businessDate";
import {
  ApiError, cancelAppointment, createAvailabilitySession, getAppointmentSlots,
  listAppointments, listAvailabilitySessions, listStaffProfiles, rescheduleAppointment
} from "../../api/heapcare";
import type {
  Appointment, AppointmentSlot, AvailabilitySession, Department, StaffProfile
} from "../../api/heapcare";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalTimeZoneId: string;
  departments: Department[];
  departmentsLoading: boolean;
  preferredDepartmentId: string;
  isActive: boolean;
  canRead: boolean;
  canManage: boolean;
  canReadStaff: boolean;
  canPublishAvailability: boolean;
  staffRevision?: number;
  onBusyChange: (busy: boolean) => void;
  onAppointmentUpdated?: (appointment: Appointment) => void;
  onDepartmentChange: (departmentId: string) => void;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "The appointment or slot changed. Refresh the list and try again.";
    return error.message;
  }
  return error instanceof Error ? error.message : "The appointment request could not be completed.";
}

function formatDateTime(value: string, timeZoneId?: string): string {
  return new Date(value).toLocaleString([], { dateStyle: "medium", timeStyle: "short", ...(timeZoneId ? { timeZone: timeZoneId } : {}) });
}

function formatSlotTime(value: string, timeZoneId?: string): string {
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZoneId ? { timeZone: timeZoneId } : {})
  });
}

function providerName(staff: StaffProfile): string {
  return [staff.givenName, staff.middleName, staff.familyName].filter(Boolean).join(" ");
}

export function AppointmentManagement({
  baseUrl, accessToken, tenantId, hospitalId, hospitalTimeZoneId, departments, departmentsLoading, preferredDepartmentId, isActive, canRead, canManage,
  canReadStaff, canPublishAvailability, staffRevision = 0, onBusyChange, onAppointmentUpdated, onDepartmentChange
}: Props) {
  const [departmentId, setDepartmentId] = useState(preferredDepartmentId);
  const lastAutoLoadContext = useRef("");
  const listRequestVersion = useRef(0);
  const rescheduleSessionsRequestVersion = useRef(0);
  const rescheduleSlotsRequestVersion = useRef(0);
  const [date, setDate] = useState(() => getTodayBusinessDate(hospitalTimeZoneId));
  const [fromDate, setFromDate] = useState(() => getTodayBusinessDate(hospitalTimeZoneId));
  const [toDate, setToDate] = useState(() => getTodayBusinessDate(hospitalTimeZoneId));
  const [status, setStatus] = useState("");
  const [providerFilterStaffId, setProviderFilterStaffId] = useState("");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [sessionTimeZones, setSessionTimeZones] = useState<Record<string, string>>({});
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasLoadedAppointments, setHasLoadedAppointments] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmCancelId, setConfirmCancelId] = useState("");

  const [staff, setStaff] = useState<StaffProfile[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);
  const [staffError, setStaffError] = useState("");
  const [providerStaffId, setProviderStaffId] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("13:00");
  const [slotDuration, setSlotDuration] = useState("30");
  const [timeZoneId, setTimeZoneId] = useState(hospitalTimeZoneId);
  const [publishing, setPublishing] = useState(false);
  const [availabilityNotice, setAvailabilityNotice] = useState("");
  const [availabilityError, setAvailabilityError] = useState("");

  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(() => getTodayBusinessDate(hospitalTimeZoneId));
  const [rescheduleSessions, setRescheduleSessions] = useState<AvailabilitySession[]>([]);
  const [rescheduleSessionId, setRescheduleSessionId] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<AppointmentSlot[]>([]);
  const [rescheduleSlotStart, setRescheduleSlotStart] = useState("");
  const [rescheduleSessionsLoading, setRescheduleSessionsLoading] = useState(false);
  const [rescheduleSlotsLoading, setRescheduleSlotsLoading] = useState(false);
  const [rescheduleLoading, setRescheduleLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");

  const providers = useMemo(() => staff.filter(item =>
    item.isActive && !!item.providerDesignation && item.assignments.some(assignment =>
      assignment.isActive && assignment.hospitalId === hospitalId &&
      assignment.departmentId === departmentId && assignment.effectiveFrom <= date &&
      (!assignment.effectiveTo || assignment.effectiveTo >= date)
    )
  ), [staff, hospitalId, departmentId, date]);

  const selectedRescheduleSession = rescheduleSessions.find(session => session.id === rescheduleSessionId);
  const searchableProviders = useMemo(() => staff.filter(item =>
    item.isActive && !!item.providerDesignation && item.assignments.some(assignment =>
      assignment.isActive && assignment.hospitalId === hospitalId &&
      assignment.departmentId === departmentId &&
      assignment.effectiveFrom <= toDate &&
      (!assignment.effectiveTo || assignment.effectiveTo >= fromDate)
    )
  ), [staff, hospitalId, departmentId, fromDate, toDate]);

  useEffect(() => {
    setProviderFilterStaffId("");
  }, [hospitalId, tenantId, departmentId]);

  useEffect(() => {
    setProviderFilterStaffId(current =>
      current && !searchableProviders.some(provider => provider.id === current) ? "" : current
    );
  }, [searchableProviders]);

  const assignedWithoutDesignationCount = useMemo(() => staff.filter(item =>
    item.isActive && !item.providerDesignation && item.assignments.some(assignment =>
      assignment.isActive && assignment.hospitalId === hospitalId &&
      assignment.departmentId === departmentId && assignment.effectiveFrom <= date &&
      (!assignment.effectiveTo || assignment.effectiveTo >= date)
    )
  ).length, [staff, hospitalId, departmentId, date]);

  const publishPrerequisite = departmentsLoading
    ? ""
    : !departmentId
      ? departments.length === 0
      ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
      : "Choose a department before publishing provider availability."
    : staffLoading
      ? ""
      : staffError
        ? ""
        : providers.length === 0
          ? assignedWithoutDesignationCount > 0
            ? "Active staff are assigned to this department, but none have a Provider designation set. Open Staff, edit the doctor's profile, and add a Provider designation (e.g. MBBS or Consultant)."
            : "No active provider assignment is available for this department and date. Open Staff to assign an eligible provider before publishing."
          : !providerStaffId
            ? "Choose an assigned provider before publishing availability."
            : !date
              ? "Choose a date before publishing availability."
              : !timeZoneId.trim()
                ? "Enter the hospital time zone before publishing availability."
                : "";

  const appointmentRangeDays = fromDate && toDate
    ? Math.floor((Date.parse(`${toDate}T00:00:00Z`) - Date.parse(`${fromDate}T00:00:00Z`)) / 86_400_000) + 1
    : 0;
  const appointmentListPrerequisite = departmentsLoading
    ? ""
    : !departmentId
      ? departments.length === 0
      ? "No departments are available in this hospital context. Ask a facility administrator to configure departments or review your access."
      : "Choose a department before loading appointments."
    : !fromDate || !toDate
      ? "Choose both a start and end date before loading appointments."
      : toDate < fromDate
        ? "The end date must be on or after the start date."
        : appointmentRangeDays > 31
          ? "Appointment searches are limited to 31 inclusive calendar days."
          : "";


  useEffect(() => {
    setDepartmentId(current => {
      if (departments.some(item => item.id === preferredDepartmentId)) return preferredDepartmentId;
      if (departments.some(item => item.id === current)) return current;
      return departments.length === 1 ? departments[0].id : "";
    });
  }, [departments, hospitalId, preferredDepartmentId]);

  useEffect(() => {
    if (!canReadStaff && !canPublishAvailability) {
      setStaff([]);
      setStaffError("");
      setStaffLoading(false);
      setProviderStaffId("");
      setProviderFilterStaffId("");
      return;
    }
    let active = true;
    setStaffLoading(true);
    setStaffError("");
    setStaff([]);
    setProviderStaffId("");
    listStaffProfiles(baseUrl, accessToken, tenantId)
      .then(result => { if (active) setStaff(result.items); })
      .catch(cause => { if (active) setStaffError(errorMessage(cause)); })
      .finally(() => { if (active) setStaffLoading(false); });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, canReadStaff, canPublishAvailability, staffRevision]);

  useEffect(() => {
    rescheduleSessionsRequestVersion.current += 1;
    rescheduleSlotsRequestVersion.current += 1;
    setAppointments([]);
    setSessionTimeZones({});
    setTotalCount(0);
    setPage(1);
    setTotalPages(0);
    setHasLoadedAppointments(false);
    setError("");
    setNotice("");
    setConfirmCancelId("");
    setRescheduling(null);
    setRescheduleSessions([]);
    setRescheduleSessionId("");
    setRescheduleSlots([]);
    setRescheduleSlotStart("");
    setRescheduleSessionsLoading(false);
    setRescheduleSlotsLoading(false);
    setRescheduleError("");
  }, [hospitalId, tenantId, departmentId, fromDate, toDate, status, providerFilterStaffId]);

  useEffect(() => () => {
    rescheduleSessionsRequestVersion.current += 1;
    rescheduleSlotsRequestVersion.current += 1;
  }, []);

  const refreshAppointments = useCallback(async (nextPage = 1) => {
    if (!canRead || !departmentId || !fromDate || !toDate || appointmentListPrerequisite) return;
    const requestVersion = ++listRequestVersion.current;
    setLoading(true); setError(""); setNotice(""); setConfirmCancelId("");
    try {
      const result = await listAppointments(
        baseUrl, accessToken, tenantId, hospitalId, departmentId,
        fromDate, toDate, status || undefined, providerFilterStaffId || undefined, nextPage
      );
      if (requestVersion !== listRequestVersion.current) return;
      setAppointments(result.items);
      const zoneEntries: [string, string][] = result.items
        .filter(item => !!item.timeZoneId)
        .map(item => [item.availabilitySessionId, item.timeZoneId as string]);
      setSessionTimeZones(Object.fromEntries(zoneEntries));
      setTotalCount(result.totalCount);
      setPage(result.page);
      setTotalPages(result.totalPages);
      setHasLoadedAppointments(true);
    } catch (cause) {
      if (requestVersion !== listRequestVersion.current) return;
      setError(errorMessage(cause));
      setAppointments([]);
      setSessionTimeZones({});
      setTotalCount(0);
      setTotalPages(0);
    } finally {
      if (requestVersion === listRequestVersion.current) setLoading(false);
    }
  }, [
    canRead, baseUrl, accessToken, tenantId, hospitalId, departmentId,
    fromDate, toDate, status, providerFilterStaffId, appointmentListPrerequisite
  ]);

  useEffect(() => {
    if (!isActive) {
      lastAutoLoadContext.current = "";
      return;
    }
    if (!canRead || !departmentId || appointmentListPrerequisite) {
      lastAutoLoadContext.current = "";
      return;
    }
    const contextKey = `${tenantId}:${hospitalId}:${departmentId}:${fromDate}:${toDate}:${status}:${providerFilterStaffId}`;
    if (lastAutoLoadContext.current === contextKey) return;
    lastAutoLoadContext.current = contextKey;
    void refreshAppointments(1);
  }, [
    isActive, canRead, departmentId, fromDate, toDate, status, providerFilterStaffId,
    appointmentListPrerequisite, refreshAppointments
  ]);

  async function publishAvailability(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPublishAvailability || !departmentId || !providerStaffId || publishing) return;
    setPublishing(true); onBusyChange(true); setAvailabilityError(""); setAvailabilityNotice("");
    try {
      await createAvailabilitySession(baseUrl, accessToken, tenantId, hospitalId, {
        departmentId, providerStaffId, localDate: date, startLocalTime: `${startTime}:00`,
        endLocalTime: `${endTime}:00`, slotDurationMinutes: Number(slotDuration), timeZoneId: timeZoneId.trim()
      });
      setAvailabilityNotice("Provider availability published. Reception can now book its slots.");
      setProviderStaffId("");
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setAvailabilityError("This provider already has an overlapping availability session for the selected date and time window (or the assignment changed). Choose a non-overlapping time window.");
      } else {
        setAvailabilityError(errorMessage(cause));
      }
    }
    finally { setPublishing(false); onBusyChange(false); }
  }

  async function beginReschedule(appointment: Appointment) {
    const rescheduleBusinessDate = getTodayBusinessDate(hospitalTimeZoneId);
    const requestVersion = ++rescheduleSessionsRequestVersion.current;
    rescheduleSlotsRequestVersion.current += 1;
    setRescheduling(appointment);
    setRescheduleDate(rescheduleBusinessDate);
    setRescheduleError("");
    setRescheduleSessions([]);
    setRescheduleSlots([]);
    setRescheduleSessionId("");
    setRescheduleSlotStart("");
    setRescheduleSessionsLoading(true);
    setRescheduleSlotsLoading(false);
    try {
      const result = await listAvailabilitySessions(baseUrl, accessToken, tenantId, hospitalId, rescheduleBusinessDate, appointment.departmentId);
      if (requestVersion === rescheduleSessionsRequestVersion.current) {
        setRescheduleSessions(result.items);
      }
    } catch (cause) {
      if (requestVersion === rescheduleSessionsRequestVersion.current) setRescheduleError(errorMessage(cause));
    } finally {
      if (requestVersion === rescheduleSessionsRequestVersion.current) setRescheduleSessionsLoading(false);
    }
  }

  async function loadRescheduleDate(nextDate: string) {
    const requestVersion = ++rescheduleSessionsRequestVersion.current;
    rescheduleSlotsRequestVersion.current += 1;
    setRescheduleDate(nextDate);
    setRescheduleSessions([]);
    setRescheduleSessionId("");
    setRescheduleSlots([]);
    setRescheduleSlotStart("");
    setRescheduleError("");
    setRescheduleSlotsLoading(false);
    if (!rescheduling || !nextDate) {
      setRescheduleSessionsLoading(false);
      return;
    }
    setRescheduleSessionsLoading(true);
    try {
      const result = await listAvailabilitySessions(baseUrl, accessToken, tenantId, hospitalId, nextDate, rescheduling.departmentId);
      if (requestVersion === rescheduleSessionsRequestVersion.current) {
        setRescheduleSessions(result.items);
      }
    } catch (cause) {
      if (requestVersion === rescheduleSessionsRequestVersion.current) setRescheduleError(errorMessage(cause));
    } finally {
      if (requestVersion === rescheduleSessionsRequestVersion.current) setRescheduleSessionsLoading(false);
    }
  }

  async function chooseRescheduleSession(sessionId: string) {
    const requestVersion = ++rescheduleSlotsRequestVersion.current;
    setRescheduleSessionId(sessionId);
    setRescheduleSlots([]);
    setRescheduleSlotStart("");
    setRescheduleError("");
    if (!sessionId) {
      setRescheduleSlotsLoading(false);
      return;
    }
    setRescheduleSlotsLoading(true);
    try {
      const slots = await getAppointmentSlots(baseUrl, accessToken, tenantId, hospitalId, sessionId);
      if (requestVersion === rescheduleSlotsRequestVersion.current) setRescheduleSlots(slots);
    } catch (cause) {
      if (requestVersion === rescheduleSlotsRequestVersion.current) setRescheduleError(errorMessage(cause));
    } finally {
      if (requestVersion === rescheduleSlotsRequestVersion.current) setRescheduleSlotsLoading(false);
    }
  }

  function closeReschedule() {
    rescheduleSessionsRequestVersion.current += 1;
    rescheduleSlotsRequestVersion.current += 1;
    setRescheduling(null);
    setRescheduleSessions([]);
    setRescheduleSessionId("");
    setRescheduleSlots([]);
    setRescheduleSlotStart("");
    setRescheduleSessionsLoading(false);
    setRescheduleSlotsLoading(false);
    setRescheduleError("");
  }

  async function saveReschedule() {
    if (!rescheduling || !rescheduleSessionId || !rescheduleSlotStart || !canManage || rescheduleLoading) return;
    setRescheduleLoading(true); onBusyChange(true); setRescheduleError("");
    try {
      await rescheduleAppointment(baseUrl, accessToken, tenantId, hospitalId, rescheduling.id, {
        availabilitySessionId: rescheduleSessionId, patientId: rescheduling.patientId,
        slotStartsAtUtc: rescheduleSlotStart, reason: rescheduling.reason
      });
      setRescheduling(null);
      await refreshAppointments(page);
      setNotice("Appointment rescheduled. Its previous booking remains in the appointment lineage.");
    } catch (cause) { setRescheduleError(errorMessage(cause)); }
    finally { setRescheduleLoading(false); onBusyChange(false); }
  }

  async function cancelSelected(appointment: Appointment) {
    if (!canManage || confirmCancelId !== appointment.id) {
      setConfirmCancelId(appointment.id);
      return;
    }
    setLoading(true); onBusyChange(true); setError(""); setNotice("");
    try {
      const updatedAppointment = await cancelAppointment(baseUrl, accessToken, tenantId, hospitalId, appointment.id);
      onAppointmentUpdated?.(updatedAppointment);
      setConfirmCancelId("");
      await refreshAppointments(page);
      setNotice("Appointment cancelled.");
    } catch (cause) {
      setConfirmCancelId("");
      setError(errorMessage(cause));
    }
    finally { setLoading(false); onBusyChange(false); }
  }

  return <section className="section appointment-management-section" id="appointment-management">
    <div className="section-heading"><div><label>SCHEDULING OPERATIONS</label><h2>Appointment management</h2><p className="helper-text">Publish provider availability and manage bookings for the selected department and local date.</p></div></div>

    {canPublishAvailability && <div className="search-panel appointment-publish-panel">
      <div className="workflow-step"><span>01</span><div><strong>Publish provider availability</strong><small>Only active providers assigned to this hospital and department on the selected date are eligible.</small></div></div>
      <form className="appointment-publish-form" onSubmit={publishAvailability}>
        <div><label htmlFor="availability-date">Local date</label><input id="availability-date" type="date" value={date} onChange={event => setDate(event.target.value)} required disabled={publishing} /></div>
        <div><label htmlFor="availability-provider">Provider</label><select id="availability-provider" value={providerStaffId} onChange={event => setProviderStaffId(event.target.value)} required disabled={!departmentId || staffLoading}><option value="">Select assigned provider</option>{providers.map(provider => <option key={provider.id} value={provider.id}>{providerName(provider)} · {provider.providerDesignation}</option>)}</select></div>
        <div><label htmlFor="availability-start">Start time</label><input id="availability-start" type="time" value={startTime} onChange={event => setStartTime(event.target.value)} required /></div>
        <div><label htmlFor="availability-end">End time</label><input id="availability-end" type="time" value={endTime} onChange={event => setEndTime(event.target.value)} required /></div>
        <div><label htmlFor="availability-duration">Slot duration</label><select id="availability-duration" value={slotDuration} onChange={event => setSlotDuration(event.target.value)}><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="45">45 minutes</option><option value="60">60 minutes</option></select></div>
        <div><label htmlFor="availability-timezone">Hospital time zone</label><input id="availability-timezone" value={timeZoneId} onChange={event => setTimeZoneId(event.target.value)} maxLength={100} required /></div>
        <div className="appointment-publish-action">{publishPrerequisite && <ActionPrerequisiteHint id="availability-publish-prerequisite">{publishPrerequisite}</ActionPrerequisiteHint>}<button type="submit" aria-describedby={publishPrerequisite ? "availability-publish-prerequisite" : undefined} disabled={publishing || !departmentId || !providerStaffId || !date || !timeZoneId.trim() || staffLoading || providers.length === 0}>{publishing ? "Publishing…" : "Publish availability"}</button></div>
      </form>
      {staffLoading && <p className="inline-status" role="status">Loading assigned providers…</p>}
      {staffError && <p className="inline-error" role="alert">{staffError}</p>}
      
      {availabilityError && <p className="inline-error" role="alert">{availabilityError}</p>}
      {availabilityNotice && <p className="registration-success" role="status">{availabilityNotice}</p>}
    </div>}

    {canRead && <div className="search-panel appointment-list-panel">
      <div className="appointment-list-toolbar">
        <div><label htmlFor="appointment-list-department">Department</label><select id="appointment-list-department" value={departmentId} onChange={event => { setDepartmentId(event.target.value); onDepartmentChange(event.target.value); }} disabled={loading}><option value="">Select department</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div><label htmlFor="appointment-list-from-date">From local date</label><input id="appointment-list-from-date" type="date" value={fromDate} onChange={event => setFromDate(event.target.value)} disabled={loading} /></div>
        <div><label htmlFor="appointment-list-to-date">To local date</label><input id="appointment-list-to-date" type="date" min={fromDate || undefined} value={toDate} onChange={event => setToDate(event.target.value)} disabled={loading} /></div>
        <div><label htmlFor="appointment-list-status">Status</label><select id="appointment-list-status" value={status} onChange={event => setStatus(event.target.value)} disabled={loading}><option value="">All statuses</option><option value="Booked">Booked</option><option value="Cancelled">Cancelled</option><option value="Completed">Completed</option><option value="NoShow">No-show</option></select></div>
        {(canReadStaff || canPublishAvailability) && <div><label htmlFor="appointment-list-provider">Provider</label><select id="appointment-list-provider" value={providerFilterStaffId} onChange={event => setProviderFilterStaffId(event.target.value)} disabled={loading || staffLoading || !departmentId}><option value="">All providers</option>{searchableProviders.map(provider => <option key={provider.id} value={provider.id}>{providerName(provider)} · {provider.providerDesignation}</option>)}</select></div>}
        {appointmentListPrerequisite && <ActionPrerequisiteHint id="appointment-list-prerequisite">{appointmentListPrerequisite}</ActionPrerequisiteHint>}<button type="button" aria-describedby={appointmentListPrerequisite ? "appointment-list-prerequisite" : undefined} onClick={() => refreshAppointments(1)} disabled={!departmentId || !!appointmentListPrerequisite || loading}>{loading ? "Loading…" : "Load appointments"}</button>
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}
      {appointments.length > 0 && <p className="result-count" role="status">{totalCount} appointment{totalCount === 1 ? "" : "s"} · page {page} of {Math.max(totalPages, 1)}</p>}
      {appointments.length === 0 && !loading && !error && hasLoadedAppointments && <p className="inline-status" role="status">{totalCount === 0
        ? "No appointments match the selected filters. Adjust the date range or clear a filter and search again."
        : "No appointments are available on this page. Return to a previous page or reload the list."}</p>}
      {appointments.length === 0 && !loading && !error && !hasLoadedAppointments && <p className="inline-status" role="status">Select a department and an inclusive date range, then load appointments.</p>}
      {appointments.length > 0 && <div className="appointment-record-list">
        {appointments.map(appointment => <article className="appointment-record" key={appointment.id}>
          <div className="appointment-record-main">
            <div><strong>{formatDateTime(appointment.slotStartsAtUtc, sessionTimeZones[appointment.availabilitySessionId])}</strong><small>Patient reference · {appointment.patientId.slice(0, 8)} · Provider · {appointment.providerStaffId.slice(0, 8)}</small></div>
            <span className={`appointment-status status-${appointment.status.toLowerCase()}`}>{appointment.status}</span>
          </div>
          {appointment.reason && <p>{appointment.reason}</p>}
          {canManage && appointment.status === "Booked" && <div className="appointment-record-actions">
            <button type="button" onClick={() => void beginReschedule(appointment)} disabled={loading || !!rescheduling}>Reschedule</button>
            <button type="button" className="danger-action" onClick={() => void cancelSelected(appointment)} disabled={loading}>{confirmCancelId === appointment.id ? "Confirm cancellation" : "Cancel appointment"}</button>
            {confirmCancelId === appointment.id && <button type="button" className="secondary-action" onClick={() => setConfirmCancelId("")}>Keep appointment</button>}
          </div>}
          {rescheduling?.id === appointment.id && <div className="reschedule-panel">
            <strong>Choose a new appointment slot</strong>
            <div className="appointment-list-toolbar"><div><label htmlFor={`reschedule-date-${appointment.id}`}>New local date</label><input id={`reschedule-date-${appointment.id}`} type="date" min={getTodayBusinessDate(hospitalTimeZoneId)} value={rescheduleDate} onChange={event => void loadRescheduleDate(event.target.value)} disabled={rescheduleLoading} /></div><div><label htmlFor={`reschedule-session-${appointment.id}`}>Provider session</label><select id={`reschedule-session-${appointment.id}`} value={rescheduleSessionId} onChange={event => void chooseRescheduleSession(event.target.value)} disabled={rescheduleSessionsLoading || rescheduleLoading}><option value="">Select session</option>{rescheduleSessions.map(session => <option key={session.id} value={session.id}>{session.providerName}{session.providerDesignation ? " · " + session.providerDesignation : ""} · {formatDateTime(session.startsAtUtc, session.timeZoneId)}</option>)}</select></div></div>
            {rescheduleSessionsLoading && <p className="inline-status" role="status">Loading provider sessions…</p>}
            {!rescheduleSessionsLoading && !rescheduleError && rescheduleSessions.length === 0 && <p className="inline-status" role="status">No provider sessions are available for this date. Choose another date or ask an authorized appointments administrator to publish availability.</p>}
            {rescheduleSlotsLoading && <p className="inline-status" role="status">Loading available slots…</p>}
            {rescheduleSessionId && !rescheduleSlotsLoading && !rescheduleError && rescheduleSlots.length === 0 && <p className="inline-status" role="status">No slots are available in this provider session. Choose another session or date.</p>}
            {rescheduleSlots.length > 0 && <div className="slot-grid" role="group" aria-label="Reschedule appointment slots">{rescheduleSlots.map(slot => {
              const timeLabel = formatSlotTime(slot.startsAtUtc, selectedRescheduleSession?.timeZoneId);
              const availabilityLabel = slot.isAvailable ? "Available" : "Unavailable";
              return <button type="button" key={slot.startsAtUtc} aria-label={`${timeLabel}, ${availabilityLabel}`} disabled={!slot.isAvailable || rescheduleSlotsLoading || rescheduleLoading} aria-pressed={rescheduleSlotStart === slot.startsAtUtc} className={rescheduleSlotStart === slot.startsAtUtc ? "slot-selected" : ""} onClick={() => setRescheduleSlotStart(slot.startsAtUtc)}><span>{timeLabel}</span><small>{availabilityLabel}</small></button>;
            })}</div>}
            {rescheduleError && <p className="inline-error" role="alert">{rescheduleError}</p>}
            <div className="registration-actions"><button type="button" onClick={() => void saveReschedule()} disabled={!rescheduleSlotStart || rescheduleLoading || rescheduleSessionsLoading || rescheduleSlotsLoading}>{rescheduleLoading ? "Rescheduling…" : "Confirm new slot"}</button><button type="button" className="secondary-action" onClick={closeReschedule} disabled={rescheduleLoading}>Close</button></div>
          </div>}
        </article>)}
      </div>}
      {totalPages > 1 && <div className="pagination"><button type="button" onClick={() => void refreshAppointments(page - 1)} disabled={loading || page <= 1}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" onClick={() => void refreshAppointments(page + 1)} disabled={loading || page >= totalPages}>Next</button></div>}
    </div>}
  </section>;
}
