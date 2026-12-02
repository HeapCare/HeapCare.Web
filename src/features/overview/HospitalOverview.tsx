import { useEffect, useRef, useState } from "react";
import {
  ApiError, getDailyCollectionReport, getPatientIdentifierPolicy, listAppointments,
  listBillingServiceItems, listQueue, listStaffProfiles, listTenantMemberships
} from "../../api/heapcare";
import type { DailyCollectionReport, Department } from "../../api/heapcare";
import { getOverviewStartActions } from "./overviewStartActions";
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
  timeZoneId: string;
  canReadAppointments: boolean;
  canManageAppointments: boolean;
  canReadQueue: boolean;
  canReadCollection: boolean;
  canReadBilling: boolean;
  canReadPatients: boolean;
  canRegisterPatients: boolean;
  canReadClinical: boolean;
  canReadStaff: boolean;
  primaryRole: string;
  canReadFacilities: boolean;
  canReadIdentifierPolicy: boolean;
  canReadBillingCatalogue: boolean;
  canManageMemberships: boolean;
  isActive?: boolean;
}

const today = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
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

export function HospitalOverview({
  baseUrl, accessToken, tenantId, hospitalId, hospitalName, departments, preferredDepartmentId, onDepartmentChange, timeZoneId,
  canReadAppointments, canManageAppointments, canReadQueue, canReadCollection, canReadBilling, canReadPatients, canRegisterPatients, canReadClinical, canReadStaff, primaryRole,
  canReadFacilities, canReadIdentifierPolicy, canReadBillingCatalogue, canManageMemberships, isActive = false
}: Props) {
  const [departmentId, setDepartmentId] = useState("");
  const [date, setDate] = useState(today());
  const [appointmentCount, setAppointmentCount] = useState<number | null>(null);
  const [queueCount, setQueueCount] = useState<number | null>(null);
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

  async function refresh() {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setAppointmentError(""); setQueueError(""); setCollectionError("");
    const tasks: Promise<void>[] = [];
    if (canReadAppointments && departmentId) {
      tasks.push(listAppointments(baseUrl, accessToken, tenantId, hospitalId, departmentId, date, date)
        .then(result => { if (sequence === requestSequence.current) setAppointmentCount(result.totalCount); })
        .catch(error => { if (sequence === requestSequence.current) { setAppointmentCount(null); setAppointmentError(failure(error)); } }));
    } else setAppointmentCount(null);
    if (canReadQueue && departmentId) {
      tasks.push(listQueue(baseUrl, accessToken, tenantId, hospitalId, departmentId, date)
        .then(result => { if (sequence === requestSequence.current) setQueueCount(result.totalCount); })
        .catch(error => { if (sequence === requestSequence.current) { setQueueCount(null); setQueueError(failure(error)); } }));
    } else setQueueCount(null);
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
  }, [baseUrl, accessToken, tenantId, hospitalId, departmentId, date, timeZoneId, canReadAppointments, canReadQueue, canReadCollection]);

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

    tasks.push(Promise.resolve(canReadFacilities
      ? setupCheck(
          "facility",
          "Hospital structure",
          hospitalDepartments.length > 0 ? "review" : "needs-action",
          hospitalDepartments.length > 0
            ? `${hospitalDepartments.length} department(s) are visible. This check covers departments only; review other facility requirements separately.`
            : "No departments are visible for this hospital in your authorized scope.",
          "#facilities"
        )
      : setupCheck(
          "facility",
          "Hospital structure",
          "not-verified",
          "Facility read access is not assigned; ask an administrator to verify the hospital structure."
        )));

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
    } else {
      tasks.push(Promise.resolve(setupCheck(
        "mrn",
        "Patient identifier policy",
        "not-verified",
        "Patient identifier policy read access is not assigned; ask an administrator to verify it."
      )));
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
    } else {
      tasks.push(Promise.resolve(setupCheck(
        "staff",
        "Staff and provider assignments",
        "not-verified",
        "Staff directory read access is not assigned; ask an administrator to verify staffing."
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
    } else {
      tasks.push(Promise.resolve(setupCheck(
        "billing",
        "Billing service catalogue",
        "not-verified",
        "Billing catalogue read access is not assigned; ask an authorized billing administrator to verify it."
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
    } else {
      tasks.push(Promise.resolve(setupCheck(
        "team",
        "Team access",
        "not-verified",
        "Membership administration access is not assigned; ask a tenant administrator to review team access."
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

  const startActions = getOverviewStartActions(primaryRole, {
    canReadPatients,
    canRegisterPatients,
    canReadAppointments,
    canManageAppointments,
    canReadQueue,
    canReadClinical,
    canReadBilling,
    canReadFacilities,
    canReadStaff,
    canManageMemberships
  });

  return <section className="section hospital-overview-section" id="overview">
    <div className="section-heading overview-heading">
      <div><label>HOSPITAL OPERATIONS</label><h2>Today at a glance</h2><p className="helper-text">{hospitalName} · Date and collection use {timeZoneId}</p></div>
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
          <p>Common starting points based on the access assigned to your current membership. These are navigation shortcuts, not a count of pending work.</p>
        </div>
      </div>
      {startActions.length > 0
        ? <div className="overview-start-grid">
            {startActions.map(action => (
              <article className="overview-start-card" key={action.id}>
                <div><strong>{action.title}</strong><p>{action.description}</p></div>
                <a href={action.href}>Open workspace</a>
              </article>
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
        <span className="overview-metric-icon">₹</span><small>COLLECTED TODAY</small>
        <strong>{collection ? currency.format(collection.totalCollected) : "—"}</strong>
        <p>{collectionError || (collection ? `${collection.paymentCount.toLocaleString("en-IN")} payments · hospital-wide` : "Daily collection summary is not available")}</p>
      </article>}
    </div>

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

    <section className="overview-setup-panel" aria-labelledby="overview-setup-title">
      <div className="overview-setup-heading">
        <div>
          <span className="overview-setup-eyebrow">GETTING STARTED</span>
          <h3 id="overview-setup-title">Hospital setup checklist</h3>
          <p>Read-only checks based on the permissions available to your current membership. A visible record is a prompt to review, not a certification that the setup is complete.</p>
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
    </section>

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
