import { useEffect, useRef, useState } from "react";
import {
  ApiError, getCurrentUserStaffContext, getDailyCollectionReport, getPatientIdentifierPolicy, listAppointments,
  listBillingServiceItems, listPendingInvoiceVisits, listQueue, listStaffProfiles, listTenantMemberships
} from "../../api/heapcare";
import type { Appointment, DailyCollectionReport, Department, PendingInvoiceVisit, QueueEntry } from "../../api/heapcare";
import { getTodayBusinessDate } from "../../utils/businessDate";
import { getOverviewStartActionGroups } from "./overviewStartActions";
import { getOverviewClinicalTasks, getOverviewQueueTasks } from "./overviewQueueTasks";
import { getOverviewRoleGuidance } from "./overviewRoleGuidance";
import { getOverviewSetupRecommendation, type SetupCheck, type SetupCheckState } from "./overviewSetupRecommendation";
import "./overview.css";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalName: string;
  departments: Department[];
  preferredDepartmentId: string;
  onDepartmentChange: (departmentId: string) => void;
  onOpenClinicalWorkItem: (queueEntryId: string, departmentId: string, businessDate: string) => void;
  onOpenBillingWorkItem: (departmentId: string, businessDate: string, visit: Pick<PendingInvoiceVisit, "tokenNumber" | "checkedInAtUtc"> | null) => void;
  timeZoneId: string;
  canReadAppointments: boolean;
  canPublishAvailability: boolean;
  canReadQueue: boolean;
  canManageQueue: boolean;
  canReadCollection: boolean;
  canReadBilling: boolean;
  canManageBilling: boolean;
  canReadPatients: boolean;
  canRegisterPatients: boolean;
  canReadClinical: boolean;
  canManageClinicalEncounter: boolean;
  canOpenAdmissions: boolean;
  canReadStaff: boolean;
  primaryRole: string;
  canReadFacilities: boolean;
  canReadIdentifierPolicy: boolean;
  canReadBillingCatalogue: boolean;
  canManageMemberships: boolean;
  isActive?: boolean;
}

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });


function setupCheck(
  key: string,
  title: string,
  state: SetupCheckState,
  detail: string,
  href?: string
): SetupCheck {
  return { key, title, state, detail, href };
}


function failure(error: unknown): string {
  return error instanceof Error ? error.message : "This metric could not be loaded.";
}

function formatTime(value: string, timeZoneId: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: timeZoneId
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(date);
  }
}

function displayStatus(status: string): string {
  if (status === "NoShow") return "No-show";
  return status.replace(/([a-z0-9])([A-Z])/g, "$1 $2");
}

export function HospitalOverview({
  baseUrl, accessToken, tenantId, hospitalId, hospitalName, departments, preferredDepartmentId, onDepartmentChange, onOpenClinicalWorkItem, onOpenBillingWorkItem, timeZoneId,
  canReadAppointments, canPublishAvailability, canReadQueue, canManageQueue, canReadCollection, canReadBilling, canManageBilling, canReadPatients, canRegisterPatients, canReadClinical, canManageClinicalEncounter, canOpenAdmissions, canReadStaff, primaryRole,
  canReadFacilities, canReadIdentifierPolicy, canReadBillingCatalogue, canManageMemberships, isActive = false
}: Props) {
  const [departmentId, setDepartmentId] = useState("");
  const [date, setDate] = useState(() => getTodayBusinessDate(timeZoneId));
  const dateContext = useRef({ hospitalId, timeZoneId });
  const [appointmentCount, setAppointmentCount] = useState<number | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [myAppointments, setMyAppointments] = useState<Appointment[]>([]);
  const [myAppointmentCount, setMyAppointmentCount] = useState<number | null>(null);
  const [myAppointmentError, setMyAppointmentError] = useState("");
  const [myAppointmentMessage, setMyAppointmentMessage] = useState("");
  const [myAppointmentsLoading, setMyAppointmentsLoading] = useState(false);
  const [queueCount, setQueueCount] = useState<number | null>(null);
  const [queueEntries, setQueueEntries] = useState<QueueEntry[]>([]);
  const [pendingInvoiceVisits, setPendingInvoiceVisits] = useState<PendingInvoiceVisit[]>([]);
  const [pendingInvoiceTotalCount, setPendingInvoiceTotalCount] = useState<number | null>(null);
  const [pendingInvoiceLoading, setPendingInvoiceLoading] = useState(false);
  const [pendingInvoiceError, setPendingInvoiceError] = useState("");
  const [collection, setCollection] = useState<DailyCollectionReport | null>(null);
  const [appointmentError, setAppointmentError] = useState("");
  const [queueError, setQueueError] = useState("");
  const [collectionError, setCollectionError] = useState("");
  const [loading, setLoading] = useState(false);
  const [setupChecks, setSetupChecks] = useState<SetupCheck[]>([]);
  const [setupLoading, setSetupLoading] = useState(false);
  const requestSequence = useRef(0);
  const wasActive = useRef(isActive);

  useEffect(() => {
    setDepartmentId(current => departments.some(item => item.id === preferredDepartmentId)
      ? preferredDepartmentId
      : departments.some(item => item.id === current)
        ? current
        : departments.length === 1 ? departments[0].id : "");
  }, [departments, hospitalId, preferredDepartmentId]);

  useEffect(() => {
    if (
      dateContext.current.hospitalId === hospitalId &&
      dateContext.current.timeZoneId === timeZoneId
    ) return;

    dateContext.current = { hospitalId, timeZoneId };
    setDate(getTodayBusinessDate(timeZoneId));
  }, [hospitalId, timeZoneId]);

  async function refresh() {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setAppointmentError(""); setQueueError(""); setCollectionError("");
    const tasks: Promise<void>[] = [];
    if (canReadAppointments && departmentId) {
      tasks.push(listAppointments(baseUrl, accessToken, tenantId, hospitalId, departmentId, date, date)
        .then(result => { if (sequence === requestSequence.current) { setAppointmentCount(result.totalCount); setAppointments(result.items); } })
        .catch(error => { if (sequence === requestSequence.current) { setAppointmentCount(null); setAppointments([]); setAppointmentError(failure(error)); } }));
    } else { setAppointmentCount(null); setAppointments([]); }

    // The department schedule remains unchanged. This separate preview is
    // loaded only for users who can read appointments and clinical workspace,
    // and only when their own approved staff link has an effective assignment
    // in the selected hospital/department on this business date.
    if (canReadAppointments && canReadClinical && departmentId) {
      setMyAppointmentsLoading(true);
      setMyAppointmentError("");
      setMyAppointmentMessage("");
      setMyAppointmentCount(null);
      setMyAppointments([]);
      tasks.push(getCurrentUserStaffContext(baseUrl, accessToken, tenantId)
        .then(context => {
          const hasEffectiveAssignment = context.assignments.some(assignment =>
            assignment.hospitalId === hospitalId &&
            (assignment.departmentId === null || assignment.departmentId === departmentId) &&
            assignment.effectiveFrom <= date &&
            (!assignment.effectiveTo || assignment.effectiveTo >= date)
          );
          if (!hasEffectiveAssignment) {
            if (sequence === requestSequence.current) {
              setMyAppointmentMessage("No active staff assignment matches the selected hospital, department and business date.");
            }
            return;
          }
          return listAppointments(
            baseUrl, accessToken, tenantId, hospitalId, departmentId, date, date,
            undefined, context.staffProfileId
          ).then(result => {
            if (sequence === requestSequence.current) {
              setMyAppointmentCount(result.totalCount);
              setMyAppointments(result.items);
            }
          });
        })
        .catch(error => {
          if (sequence !== requestSequence.current) return;
          setMyAppointments([]);
          setMyAppointmentCount(null);
          setMyAppointmentError(error instanceof ApiError && error.status === 404
            ? "Your staff profile is not linked to this account yet. Ask an authorized hospital administrator to complete the identity-link process."
            : failure(error));
        })
        .finally(() => {
          if (sequence === requestSequence.current) setMyAppointmentsLoading(false);
        }));
    } else {
      setMyAppointments([]);
      setMyAppointmentCount(null);
      setMyAppointmentError("");
      setMyAppointmentMessage("");
      setMyAppointmentsLoading(false);
    }

    if ((canReadQueue || (canReadClinical && canManageClinicalEncounter)) && departmentId) {
      tasks.push(listQueue(baseUrl, accessToken, tenantId, hospitalId, departmentId, date)
        .then(result => { if (sequence === requestSequence.current) { setQueueCount(canReadQueue ? result.totalCount : null); setQueueEntries(result.items); } })
        .catch(error => { if (sequence === requestSequence.current) { setQueueCount(null); setQueueEntries([]); setQueueError(failure(error)); } }));
    } else { setQueueCount(null); setQueueEntries([]); }
    if (canManageBilling && departmentId) {
      setPendingInvoiceLoading(true);
      setPendingInvoiceError("");
      tasks.push(listPendingInvoiceVisits(
        baseUrl, accessToken, tenantId, hospitalId, departmentId, date, 1, 5
      ).then(result => {
        if (sequence === requestSequence.current) {
          setPendingInvoiceVisits(result.items);
          setPendingInvoiceTotalCount(result.totalCount);
        }
      }).catch(error => {
        if (sequence === requestSequence.current) {
          setPendingInvoiceVisits([]);
          setPendingInvoiceTotalCount(null);
          setPendingInvoiceError(failure(error));
        }
      }).finally(() => {
        if (sequence === requestSequence.current) setPendingInvoiceLoading(false);
      }));
    } else {
      setPendingInvoiceVisits([]);
      setPendingInvoiceTotalCount(null);
      setPendingInvoiceError("");
      setPendingInvoiceLoading(false);
    }
    if (canReadCollection) {
      tasks.push(getDailyCollectionReport(baseUrl, accessToken, tenantId, hospitalId, date, timeZoneId)
        .then(result => { if (sequence === requestSequence.current) setCollection(result); })
        .catch(error => { if (sequence === requestSequence.current) { setCollection(null); setCollectionError(failure(error)); } }));
    } else setCollection(null);
    await Promise.all(tasks);
    if (sequence === requestSequence.current) setLoading(false);
  }

  useEffect(() => {
    void refresh();
    return () => { requestSequence.current++; };
  }, [baseUrl, accessToken, tenantId, hospitalId, departmentId, date, timeZoneId, canReadAppointments, canReadClinical, canManageClinicalEncounter, canReadQueue, canReadCollection, canManageBilling]);

  useEffect(() => {
    if (isActive && !wasActive.current) void refresh();
    wasActive.current = isActive;
  }, [isActive]);

  useEffect(() => {
    if (!isActive) return;
    let current = true;
    setSetupLoading(true);
    setSetupChecks([]);
    const hospitalDepartments = departments.filter(item => item.hospitalId === hospitalId);

    const tasks: Promise<SetupCheck>[] = [];

    if (canReadFacilities) {
      tasks.push(Promise.resolve(setupCheck(
        "facility",
        "Hospital structure",
        hospitalDepartments.length > 0 ? "review" : "needs-action",
        hospitalDepartments.length > 0
          ? `${hospitalDepartments.length} department(s) are visible. This check covers departments only; review other facility requirements separately.`
          : "No departments are visible for this hospital in your authorized scope.",
        "#facilities"
      )));
    }

    if (canReadIdentifierPolicy) {
      tasks.push(getPatientIdentifierPolicy(baseUrl, accessToken, tenantId, hospitalId)
        .then(policy => setupCheck(
          "mrn",
          "Patient identifier policy",
          "ready",
          `An MRN policy is configured with a ${policy.numberLength}-digit sequence.`,
          "#mrn-policy"
        ))
        .catch(error => error instanceof ApiError && error.status === 404
          ? setupCheck("mrn", "Patient identifier policy", "needs-action", "No MRN policy is configured for this hospital.", "#mrn-policy")
          : setupCheck("mrn", "Patient identifier policy", "not-verified", "The policy could not be verified with the current API response.", "#mrn-policy")));
    }

    if (canReadStaff) {
      tasks.push(listStaffProfiles(baseUrl, accessToken, tenantId)
        .then(page => {
          const activeProfiles = page.items.filter(profile => profile.isActive);
          const assignedProfiles = activeProfiles.filter(profile => profile.assignments.some(assignment =>
            assignment.hospitalId === hospitalId &&
            assignment.isActive &&
            !assignment.effectiveTo &&
            new Date(assignment.effectiveFrom).getTime() <= Date.now()
          ));
          return setupCheck(
            "staff",
            "Staff and provider assignments",
            assignedProfiles.length > 0 ? "review" : "needs-action",
            assignedProfiles.length > 0
              ? `${assignedProfiles.length} active profile(s) in the visible page have a current assignment at this hospital. Review department coverage and provider availability.`
              : "No active hospital assignment was found in the staff records visible to this membership.",
            "#staff-management"
          );
        })
        .catch(() => setupCheck(
          "staff",
          "Staff and provider assignments",
          "not-verified",
          "The staff directory could not be verified with the current API response.",
          "#staff-management"
        )));
    }

    if (canReadBillingCatalogue) {
      tasks.push(listBillingServiceItems(baseUrl, accessToken, tenantId, hospitalId)
        .then(items => {
          const activeItems = items.filter(item => item.isActive).length;
          return setupCheck(
            "billing",
            "Billing service catalogue",
            activeItems > 0 ? "review" : "needs-action",
            activeItems > 0
              ? `${activeItems} active service item(s) are visible. Review descriptions, prices and billing rules before use.`
              : "No active billing service items are visible for this hospital.",
            "#billing"
          );
        })
        .catch(() => setupCheck(
          "billing",
          "Billing service catalogue",
          "not-verified",
          "The billing catalogue could not be verified with the current API response.",
          "#billing"
        )));
    }

    if (canManageMemberships) {
      tasks.push(listTenantMemberships(baseUrl, accessToken, tenantId)
        .then(page => {
          const activeMemberships = page.items.filter(membership => membership.isActive).length;
          return setupCheck(
            "team",
            "Team access",
            page.totalCount > 0 ? "review" : "needs-action",
            page.totalCount > 0
              ? `${activeMemberships} active membership(s) are visible on the first page; ${page.totalCount} total membership(s) are in your manageable scope. Review each role and organization scope.`
              : "No memberships are visible in your manageable scope.",
            "#memberships"
          );
        })
        .catch(() => setupCheck(
          "team",
          "Team access",
          "not-verified",
          "Memberships could not be verified with the current API response.",
          "#memberships"
        )));
    }

    void Promise.all(tasks).then(results => {
      if (current) setSetupChecks(results);
    }).finally(() => {
      if (current) setSetupLoading(false);
    });

    return () => { current = false; };
  }, [
    isActive, baseUrl, accessToken, tenantId, hospitalId, departments,
    canReadFacilities, canReadIdentifierPolicy, canReadStaff,
    canReadBillingCatalogue, canManageMemberships
  ]);

  const setupRecommendation = getOverviewSetupRecommendation(primaryRole, setupChecks);
  const hasSetupVisibility = canReadFacilities || canReadIdentifierPolicy || canReadStaff ||
    canReadBillingCatalogue || canManageMemberships;

  const appointmentPreview = [...appointments]
    .sort((left, right) => Date.parse(left.slotStartsAtUtc) - Date.parse(right.slotStartsAtUtc))
    .slice(0, 5);
  const queueTasks = getOverviewQueueTasks(queueEntries, 5);
  const clinicalTasks = getOverviewClinicalTasks(queueEntries, 5);
  const queuePreview = queueTasks;

  const startActionGroups = getOverviewStartActionGroups(primaryRole, {
    canReadPatients,
    canRegisterPatients,
    canReadAppointments,
    canPublishAvailability,
    canReadQueue,
    canReadClinical,
    canOpenAdmissions,
    canReadBilling,
    canReadFacilities,
    canReadStaff,
    canManageMemberships
  });
  const roleGuidance = getOverviewRoleGuidance(primaryRole, {
    canReadPatients,
    canRegisterPatients,
    canReadAppointments,
    canPublishAvailability,
    canReadQueue,
    canReadClinical,
    canOpenAdmissions,
    canReadBilling,
    canReadFacilities,
    canReadStaff,
    canManageMemberships
  });

  return <section className="section hospital-overview-section" id="overview">
    <div className="section-heading overview-heading">
      <div><label>HOSPITAL OPERATIONS</label><h2>Hospital activity at a glance</h2><p className="helper-text">{hospitalName} · Date and collection use {timeZoneId}</p></div>
      <div className="overview-controls">
        {(canReadAppointments || canReadQueue) && <div><label htmlFor="overview-department">Department</label><select id="overview-department" value={departmentId} onChange={event => { setDepartmentId(event.target.value); onDepartmentChange(event.target.value); }}><option value="">Select department</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
        <div><label htmlFor="overview-date">Business date</label><input id="overview-date" type="date" value={date} onChange={event => setDate(event.target.value)} /></div>
        <button type="button" onClick={() => void refresh()} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
      </div>
    </div>

    <section className="overview-start-panel" aria-labelledby="overview-start-title">
      <div className="overview-start-heading">
        <div>
          <span className="overview-setup-eyebrow">START HERE</span>
          <h3 id="overview-start-title">Start with your work</h3>
          <p>{roleGuidance}</p>
        </div>
      </div>
      {startActionGroups.length > 0
        ? <div className="overview-start-groups">
            {startActionGroups.map(group => (
              <section className="overview-start-group" aria-labelledby={`overview-start-group-${group.id}`} key={group.id}>
                <div className="overview-start-group-heading">
                  <h4 id={`overview-start-group-${group.id}`}>{group.title}</h4>
                  <p>{group.description}</p>
                </div>
                <div className="overview-start-grid">
                  {group.actions.map(action => {
                    const recommended = action.id === group.recommendedActionId;
                    return (
                      <article className={`overview-start-card${recommended ? " overview-start-card-primary" : ""}`} key={action.id}>
                        <div>{recommended && <span className="overview-start-recommended">RECOMMENDED FIRST STEP</span>}<strong>{action.title}</strong><p>{action.description}</p></div>
                        <a href={action.href} aria-label={`Open ${action.title}`}>Open workspace</a>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        : <p className="overview-setup-loading">No additional workspace shortcuts are available for this membership. Contact a tenant administrator if you believe access is missing.</p>}
    </section>

    <div className="overview-metrics">
      {canReadAppointments && <article className="overview-metric">
        <span className="overview-metric-icon">AP</span><small>APPOINTMENTS</small>
        <strong>{appointmentCount === null ? "—" : appointmentCount.toLocaleString("en-IN")}</strong>
        <p>{appointmentError || (departmentId ? "Scheduled for the selected department and date" : "Select a department to view appointments")}</p>
      </article>}
      {canReadQueue && <article className="overview-metric">
        <span className="overview-metric-icon">Q</span><small>QUEUE ENTRIES</small>
        <strong>{queueCount === null ? "—" : queueCount.toLocaleString("en-IN")}</strong>
        <p>{queueError || (departmentId ? "Registered arrivals for the selected department and date" : "Select a department to view the queue")}</p>
      </article>}
      {canReadCollection && <article className="overview-metric">
        <span className="overview-metric-icon">₹</span><small>COLLECTION TOTAL</small>
        <strong>{collection ? currency.format(collection.totalCollected) : "—"}</strong>
        <p>{collectionError || (collection ? `${collection.paymentCount.toLocaleString("en-IN")} payments · hospital-wide for the selected date` : "Collection summary is not available")}</p>
      </article>}
    </div>

    {canReadClinical && canManageClinicalEncounter && <section className="overview-attention-panel overview-clinical-attention-panel" aria-labelledby="overview-clinical-attention-title">
      <div className="overview-attention-heading">
        <div>
          <span className="overview-setup-eyebrow">CLINICAL HAND-OFF</span>
          <h3 id="overview-clinical-attention-title">Clinical work in progress</h3>
          <p>In-progress department visits that can be continued in the Clinical worklist. Patient identity must be confirmed there before chart details are shown; this list does not expose patient identity or clinical notes.</p>
        </div>
        <a href="#clinical" aria-label="Open the clinical worklist">Open clinical worklist</a>
      </div>
      {!departmentId
        ? <p className="overview-work-message">Select a department to review in-progress clinical visits.</p>
        : loading
          ? <p className="overview-work-message" role="status">Loading clinical work in progress…</p>
          : queueError
            ? <p className="overview-work-message inline-error" role="alert">{queueError}</p>
            : clinicalTasks.length > 0
              ? <div className="overview-attention-grid">
                  {clinicalTasks.map(task => (
                    <article className="overview-attention-card" key={task.id}>
                      <div className="overview-attention-card-heading">
                        <strong>Token {task.tokenNumber}</strong>
                        <span>In Progress</span>
                      </div>
                      <p>{task.nextStep}</p>
                      <a href="#clinical" onClick={() => onOpenClinicalWorkItem(task.id, departmentId, date)} aria-label={`Open clinical worklist for token ${task.tokenNumber}`}>Continue in clinical worklist</a>
                    </article>
                  ))}
                </div>
              : <p className="overview-work-message">No in-progress visits appear in the first 50 queue results for this department and date.</p>}
      <small className="overview-attention-footnote">Department-level hand-off only; the current queue API does not assign visits to an individual clinician.</small>
    </section>}

    {canReadQueue && canManageQueue && <section className="overview-attention-panel" aria-labelledby="overview-attention-title">
      <div className="overview-attention-heading">
        <div>
          <span className="overview-setup-eyebrow">NEEDS YOUR ACTION</span>
          <h3 id="overview-attention-title">Needs your action</h3>
          <p>Open queue entries for the selected department. This view uses the queue state returned by the API and does not show patient identity or clinical details.</p>
        </div>
        <a href="#queue" aria-label="Open the arrival queue">Open arrival queue</a>
      </div>
      {!departmentId
        ? <p className="overview-work-message">Select a department to review its queue hand-offs.</p>
        : loading
          ? <p className="overview-work-message" role="status">Loading queue hand-offs…</p>
          : queueError
            ? <p className="overview-work-message inline-error" role="alert">{queueError}</p>
            : queueTasks.length > 0
              ? <div className="overview-attention-grid">
                  {queueTasks.map(task => (
                    <article className="overview-attention-card" key={task.id}>
                      <div className="overview-attention-card-heading">
                        <strong>Token {task.tokenNumber}</strong>
                        <span>{displayStatus(task.status)}</span>
                      </div>
                      <p>{task.nextStep}</p>
                      <a href="#queue" aria-label={`Open arrival queue for token ${task.tokenNumber}`}>Review queue entry</a>
                    </article>
                  ))}
                </div>
              : <p className="overview-work-message">No waiting, called or in-progress queue entries appear in the first 50 results.</p>}
      {departmentId && !loading && !queueError && queueCount !== null &&
        <small className="overview-attention-footnote">Showing up to 5 active entries from the first 50 queue results · {queueCount.toLocaleString("en-IN")} total queue records. Entries are not assigned to an individual operator in the current API contract.</small>}
    </section>}

    {canManageBilling && <section className="overview-attention-panel overview-billing-attention-panel" aria-labelledby="overview-billing-attention-title">
      <div className="overview-attention-heading">
        <div>
          <span className="overview-setup-eyebrow">BILLING HAND-OFF</span>
          <h3 id="overview-billing-attention-title">Visits awaiting invoice</h3>
          <p>In-progress and completed visits without an invoice in the selected department and business date. Only queue token, state and check-in time are displayed.</p>
        </div>
        <a href="#billing" onClick={() => departmentId && onOpenBillingWorkItem(departmentId, date, null)} aria-label="Open billing workspace">Open billing</a>
      </div>
      {!departmentId
        ? <p className="overview-work-message">Select a department to review visits awaiting invoice.</p>
        : pendingInvoiceLoading
          ? <p className="overview-work-message" role="status">Loading visits awaiting invoice…</p>
          : pendingInvoiceError
            ? <p className="overview-work-message inline-error" role="alert">{pendingInvoiceError}</p>
            : pendingInvoiceVisits.length > 0
              ? <div className="overview-attention-grid">
                  {pendingInvoiceVisits.map((visit, index) => (
                    <article className="overview-attention-card" key={`${visit.tokenNumber}:${visit.checkedInAtUtc}:${index}`}>
                      <div className="overview-attention-card-heading">
                        <strong>Token {visit.tokenNumber}</strong>
                        <span>{displayStatus(visit.status)}</span>
                      </div>
                      <p>Checked in at {formatTime(visit.checkedInAtUtc, timeZoneId)}</p>
                      <a href="#billing" onClick={() => onOpenBillingWorkItem(departmentId, date, { tokenNumber: visit.tokenNumber, checkedInAtUtc: visit.checkedInAtUtc })} aria-label={`Open billing for token ${visit.tokenNumber}`}>Open billing</a>
                    </article>
                  ))}
                </div>
              : <p className="overview-work-message">No in-progress or completed visits without an invoice were returned for this department and date.</p>}
      {departmentId && !pendingInvoiceLoading && !pendingInvoiceError && pendingInvoiceTotalCount !== null &&
        <small className="overview-attention-footnote">Showing up to {pendingInvoiceVisits.length} of {pendingInvoiceTotalCount.toLocaleString("en-IN")} visits awaiting invoice on this date.</small>}
    </section>}

    {(canReadAppointments || canReadQueue) && <section className="overview-work-panel" aria-labelledby="overview-work-title">
      <div className="overview-work-heading">
        <div>
          <span className="overview-setup-eyebrow">ACTIVITY SNAPSHOT</span>
          <h3 id="overview-work-title">Department activity</h3>
          <p>Read-only snapshot for the selected department and business date. Refresh to check for recent changes. Patient names, identifiers and clinical details are not shown.</p>
        </div>
      </div>
      <div className="overview-work-grid">
        {canReadAppointments && <section className="overview-work-card" aria-labelledby="overview-appointments-title">
          <header>
            <h4 id="overview-appointments-title">Appointments</h4>
            <a href="#appointment-management">Open schedule</a>
          </header>
          {!departmentId
            ? <p className="overview-work-message">Select a department to view its appointments.</p>
            : loading
              ? <p className="overview-work-message" role="status">Loading appointment activity…</p>
              : appointmentError
                ? <p className="overview-work-message inline-error" role="alert">{appointmentError}</p>
                : appointmentPreview.length > 0
                  ? <ul>{appointmentPreview.map(item => (
                      <li key={item.id}>
                        <strong>{formatTime(item.slotStartsAtUtc, timeZoneId)}</strong>
                        <span>{displayStatus(item.status)}</span>
                      </li>
                    ))}</ul>
                  : <p className="overview-work-message">No appointments were returned for this department and date.</p>}
          {departmentId && !loading && !appointmentError && appointmentCount !== null &&
            <small>Up to 5 from the first 25 results · {appointmentCount.toLocaleString("en-IN")} total</small>}
        </section>}
        {canReadClinical && canReadAppointments && <section className="overview-work-card" aria-labelledby="overview-my-appointments-title">
          <header>
            <h4 id="overview-my-appointments-title">My appointments</h4>
            <a href="#clinical">Open clinical workspace</a>
          </header>
          {!departmentId
            ? <p className="overview-work-message">Select a department to view your appointments.</p>
            : myAppointmentsLoading
              ? <p className="overview-work-message" role="status">Loading your appointments…</p>
              : myAppointmentError
                ? <p className="overview-work-message" role="status">{myAppointmentError}</p>
                : myAppointmentMessage
                  ? <p className="overview-work-message">{myAppointmentMessage}</p>
                  : myAppointments.length > 0
                    ? <ul>{myAppointments.slice(0, 5).map(item => (
                        <li key={item.id}>
                          <strong>{formatTime(item.slotStartsAtUtc, timeZoneId)}</strong>
                          <span>{displayStatus(item.status)}</span>
                        </li>
                      ))}</ul>
                    : myAppointmentCount === 0
                      ? <p className="overview-work-message">No appointments are assigned to you for this department and date.</p>
                      : <p className="overview-work-message">Your appointment preview is not available.</p>}
          {!myAppointmentsLoading && !myAppointmentError && !myAppointmentMessage && myAppointmentCount !== null &&
            <small>Up to 5 from your first 25 assigned appointments · {myAppointmentCount.toLocaleString("en-IN")} total</small>}
          <small>Patient names, identifiers and clinical details are not shown.</small>
        </section>}
        {canReadQueue && <section className="overview-work-card" aria-labelledby="overview-queue-title">
          <header>
            <h4 id="overview-queue-title">Department queue</h4>
            <a href="#queue">Open queue</a>
          </header>
          {!departmentId
            ? <p className="overview-work-message">Select a department to view its queue.</p>
            : loading
              ? <p className="overview-work-message" role="status">Loading queue activity…</p>
              : queueError
                ? <p className="overview-work-message inline-error" role="alert">{queueError}</p>
                : queuePreview.length > 0
                  ? <ul>{queuePreview.map(item => (
                      <li key={item.id}>
                        <strong>Token {item.tokenNumber}</strong>
                        <span>{displayStatus(item.status)}</span>
                      </li>
                    ))}</ul>
                  : <p className="overview-work-message">No waiting, called or in-progress entries were returned.</p>}
          {departmentId && !loading && !queueError && queueCount !== null &&
            <small>Up to 5 active entries from the first 50 results · {queueCount.toLocaleString("en-IN")} total</small>}
        </section>}
      </div>
    </section>}

    {isActive && !setupLoading && setupRecommendation && (
      <section className="overview-next-step" aria-labelledby="overview-next-step-title">
        <div className="overview-next-step-copy">
          <span className="overview-setup-eyebrow">NEXT SETUP STEP</span>
          <h3 id="overview-next-step-title">Recommended next step</h3>
          <strong>{setupRecommendation.title}</strong>
          <p>{setupRecommendation.detail}</p>
          <small>Based only on information visible to your current membership. This is a review prompt, not a setup certification.</small>
        </div>
        <div className="overview-next-step-action">
          <span className={`overview-next-step-state overview-next-step-state-${setupRecommendation.state}`}>
            {setupRecommendation.statusLabel}
          </span>
          {setupRecommendation.href
            ? <a href={setupRecommendation.href}>{setupRecommendation.actionLabel}</a>
            : <span>{setupRecommendation.actionLabel}</span>}
        </div>
      </section>
    )}

    {hasSetupVisibility && <section className="overview-setup-panel" aria-labelledby="overview-setup-title">
      <div className="overview-setup-heading">
        <div>
          <span className="overview-setup-eyebrow">GETTING STARTED</span>
          <h3 id="overview-setup-title">Hospital setup checklist</h3>
          <p>Only setup areas your current membership can read are shown. A visible record is a prompt to review, not a certification that the setup is complete; areas outside your access are not treated as incomplete.</p>
        </div>
        <span className="overview-setup-count">
          {setupLoading ? "Checking…" : `${setupChecks.filter(item => item.state === "ready").length} configured · ${setupChecks.filter(item => item.state === "review").length} to review · ${setupChecks.filter(item => item.state === "needs-action").length} need attention`}
        </span>
      </div>
      {setupLoading && setupChecks.length === 0
        ? <p className="overview-setup-loading" role="status">Checking available setup information…</p>
        : <div className="overview-setup-list">
            {setupChecks.map(item => (
              <article className="overview-setup-item" key={item.key}>
                <div className="overview-setup-item-copy">
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
                <div className="overview-setup-item-action">
                  <span className={`overview-setup-status overview-setup-status-${item.state}`}>
                    {item.state === "ready" ? "Configured" : item.state === "review" ? "Review" : item.state === "needs-action" ? "Setup needed" : "Not verified"}
                  </span>
                  {item.href && <a href={item.href}>Open</a>}
                </div>
              </article>
            ))}
          </div>}
    </section>}

    <div className="overview-shortcuts">
      <span>QUICK ACCESS</span>
      {canReadAppointments && <a href="#appointment-management" aria-label="Open schedule overview">Appointments <span>Manage bookings</span></a>}
      {canReadQueue && <a href="#queue" aria-label="Open patient flow">Queue <span>Arrival and patient flow</span></a>}
      {canReadBilling && <a href="#billing" aria-label="Open financial summary">Billing <span>Invoices and collection</span></a>}
      {canReadPatients && <a href="#reception" aria-label="Open patient search">Reception <span>Patient search and registration</span></a>}
      {canReadStaff && <a href="#staff-management" aria-label="Open workforce directory">Workforce <span>Staff and provider assignments</span></a>}
    </div>
  </section>;
}
