import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { OrganizationScope, Hospital, Department, TenantMembership, TenantMembershipScopeInput, TenantRole, TenantRoleAssignment, TenantRoleAssignmentAudit, Page, TenantInvitation, TenantInvitationCreateInput } from "../../api/heapcare";
import {
  ApiError,
  createTenantMembership,
  createTenantRoleAssignment,
  expireTenantRoleAssignment,
  listTenantRoleAssignments,
  listTenantRoleAssignmentHistory,
  revokeTenantRoleAssignment,
  updateTenantRoleAssignmentScopes,
  deactivateTenantMembership,
  listDepartments,
  listTenantMemberships,
  listTenantInvitations,
  createTenantInvitation,
  resendTenantInvitation,
  revokeTenantInvitation,
  expireTenantInvitation,
  listTenantRoles,
  reactivateTenantMembership,
  updateTenantMembership
} from "../../api/heapcare";


interface ScopeEditorProps {
  value: OrganizationScope[];
  onChange: (scopes: OrganizationScope[]) => void;
  allowedScopeTypes: OrganizationScope["scopeType"][];
  hospitals: Hospital[];
  departmentsByHospital: Record<string, Department[]>;
  departmentLoads: string[];
  departmentErrorsByHospital: Record<string, string>;
  onLoadDepartments: (hospitalId: string) => void;
  disabled: boolean;
  idPrefix: string;
  maxScopes?: number;
}

function chooseLeastPrivilegeRole(roleOptions: TenantRole[]): string {
  return [...roleOptions]
    .filter(role => role.isActive)
    .sort((left, right) =>
      left.permissionCodes.length - right.permissionCodes.length ||
      left.name.localeCompare(right.name))[0]?.code ?? "";
}

function createScope(type: OrganizationScope["scopeType"], hospitalId: string | null = null): OrganizationScope {
  return { scopeType: type, hospitalId: type === "Tenant" ? null : hospitalId, departmentId: null };
}

function roleGuidanceText(roleCode: string): string | null {
  switch (roleCode) {
    case "ClinicalUser":
      return "Doctor / Clinician — OPD consultations, clinical notes, encounters, and prescribing.";
    case "SoloDoctor":
      return "Solo Doctor / Clinic Owner — all-in-one access for registration, queue, consultations, prescriptions, billing & reports.";
    case "Nurse":
      return "Nurse / Clinical Assistant — queue intake, patient chart support, and encounter visibility.";
    case "Pharmacist":
      return "Pharmacist — prescription inbox, dispensing, stock lots, expiry alerts, returns & recalls.";
    case "BillingOperator":
      return "Billing Operator / Cashier — invoices, payments, receipts, catalogue & collection reports.";
    case "PatientRegistrar":
      return "Front Desk / Reception — patient registration, appointments, arrivals, and walk-in queues.";
    case "FacilityManager":
      return "Facility Operations — hospitals, departments, wards, rooms, and beds.";
    case "FacilityViewer":
      return "Read-Only — view hospital and department structure without editing.";
    case "HospitalAdmin":
      return "Hospital Operations Admin — non-clinical hospital administration (scoped to exactly 1 hospital).";
    case "TenantAdmin":
      return "Organization Admin — full tenant setup, memberships, and clinical role assignment.";
    default:
      return null;
  }
}

function ScopeEditor({
  value, onChange, allowedScopeTypes, hospitals, departmentsByHospital, departmentLoads, departmentErrorsByHospital, onLoadDepartments, disabled, idPrefix, maxScopes = 25
}: ScopeEditorProps) {
  useEffect(() => {
    value.filter(scope => scope.scopeType === "Department" && scope.hospitalId)
      .forEach(scope => onLoadDepartments(scope.hospitalId!));
  }, [value, onLoadDepartments]);

  function changeType(index: number, type: OrganizationScope["scopeType"]) {
    if (type === "Tenant") {
      onChange([createScope("Tenant")]);
      return;
    }
    const next = [...value];
    next[index] = createScope(type, next[index]?.hospitalId ?? hospitals[0]?.id ?? null);
    onChange(next);
  }

  function changeScope(index: number, patch: Partial<OrganizationScope>) {
    onChange(value.map((scope, position) => position === index ? { ...scope, ...patch } : scope));
  }

  function addScope() {
    if (value.length >= maxScopes || value.some(scope => scope.scopeType === "Tenant")) return;
    const type = allowedScopeTypes.includes("Hospital") ? "Hospital" : "Department";
    onChange([...value, createScope(type, hospitals[0]?.id ?? null)]);
  }

  return <div className="membership-scope-editor">
    {value.map((scope, index) => {
      const hospitalId = scope.hospitalId ?? "";
      const hospital = hospitals.find(item => item.id === hospitalId);
      const departmentsLoaded = !!hospitalId && Object.prototype.hasOwnProperty.call(departmentsByHospital, hospitalId);
      const departments = hospitalId ? departmentsByHospital[hospitalId] ?? [] : [];
      const departmentsLoading = !!hospitalId && departmentLoads.includes(hospitalId);
      const departmentLoadError = hospitalId ? departmentErrorsByHospital[hospitalId] : undefined;
      const departmentStatusId = idPrefix + "-scope-department-status-" + index;
      return <div className="membership-scope-row" key={index}>
        <div>
          <label htmlFor={`${idPrefix}-scope-type-${index}`}>Scope type</label>
          <select id={`${idPrefix}-scope-type-${index}`} value={scope.scopeType} disabled={disabled}
            onChange={event => changeType(index, event.target.value as OrganizationScope["scopeType"])}>
            {allowedScopeTypes.map(type => <option key={type} value={type}>{type === "Tenant" ? "Entire tenant" : type}</option>)}
          </select>
        </div>
        {scope.scopeType !== "Tenant" && <div>
          <label htmlFor={`${idPrefix}-scope-hospital-${index}`}>Hospital</label>
          <select id={`${idPrefix}-scope-hospital-${index}`} value={hospitalId} disabled={disabled || hospitals.length === 0}
            onChange={event => {
              changeScope(index, { hospitalId: event.target.value || null, departmentId: null });
              if (scope.scopeType === "Department" && event.target.value) onLoadDepartments(event.target.value);
            }}>
            <option value="">Choose hospital</option>
            {hospitals.map(hospital => <option key={hospital.id} value={hospital.id}>{hospital.name}</option>)}
          </select>
        </div>}
        {scope.scopeType === "Department" && <div>
          <label htmlFor={`${idPrefix}-scope-department-${index}`}>Department</label>
          <select id={`${idPrefix}-scope-department-${index}`} value={scope.departmentId ?? ""}
            disabled={disabled || !hospitalId || !departmentsLoaded || departmentsLoading || !!departmentLoadError || departments.length === 0}
            aria-describedby={departmentsLoading || departmentLoadError || (departmentsLoaded && departments.length === 0) ? departmentStatusId : undefined}
            onChange={event => changeScope(index, { departmentId: event.target.value || null })}>
            <option value="">Choose department</option>
            {departments.map(department => <option key={department.id} value={department.id}>{department.name}{department.code ? ` · ${department.code}` : ""}</option>)}
          </select>
          {departmentsLoading && <p id={departmentStatusId} className="inline-status" role="status">Loading departments for {hospital?.name ?? "the selected hospital"}…</p>}
          {departmentLoadError && <div id={departmentStatusId}>
            <p className="inline-error" role="alert">Departments for {hospital?.name ?? "the selected hospital"} could not be loaded. {departmentLoadError}</p>
            <button type="button" className="clinical-secondary" onClick={() => onLoadDepartments(hospitalId)} disabled={disabled || departmentsLoading}>Retry departments for {hospital?.name ?? "selected hospital"}</button>
          </div>}
          {departmentsLoaded && departments.length === 0 && !departmentsLoading && !departmentLoadError &&
            <p id={departmentStatusId} className="inline-status" role="status">No departments are available in {hospital?.name ?? "the selected hospital"}.</p>}
        </div>}
        {value.length > 1 && <button type="button" className="queue-action-danger membership-remove-scope"
          onClick={() => onChange(value.filter((_, position) => position !== index))} disabled={disabled}>Remove scope</button>}
      </div>;
    })}
    {!value.some(scope => scope.scopeType === "Tenant") && value.length < maxScopes &&
      <button type="button" className="clinical-secondary membership-add-scope" onClick={addScope} disabled={disabled || hospitals.length === 0}>Add another scope</button>}
    {getAssignmentScopeValidationError(value) && <p className="inline-error" role="alert">{getAssignmentScopeValidationError(value)}</p>}
    {value.some(scope => scope.scopeType === "Tenant") && <p className="helper-text">Tenant-wide access is exclusive and cannot be combined with hospital or department scopes.</p>}
  </div>;
}

interface Props {
  isActive?: boolean;
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  currentIssuer: string;
  currentSubject: string;
  permissions: string[];
  scopes: OrganizationScope[];
  hospitals: Hospital[];
  roleRevision: number;
  onBusyChange: (busy: boolean) => void;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "The membership changed or a protected administrator rule prevents this action. Refresh and review the current assignments.";
    return error.message;
  }
  return error instanceof Error ? error.message : "The membership request could not be completed.";
}

function formatScope(scope: OrganizationScope, hospitals: Hospital[], departmentsByHospital: Record<string, Department[]>): string {
  if (scope.scopeType === "Tenant") return "Entire tenant";
  const hospital = hospitals.find(item => item.id === scope.hospitalId);
  const hospitalName = hospital?.name ?? "Hospital";
  if (scope.scopeType === "Hospital") return hospitalName;
  const department = scope.hospitalId
    ? departmentsByHospital[scope.hospitalId]?.find(item => item.id === scope.departmentId)
    : undefined;
  return `${hospitalName} · ${department?.name ?? "Department"}`;
}

function toAssignmentScopeInputs(value: OrganizationScope[]): TenantMembershipScopeInput[] {
  return value.map(scope => ({
    scopeType: scope.scopeType,
    hospitalId: scope.scopeType === "Tenant" ? null : scope.hospitalId,
    departmentId: scope.scopeType === "Department" ? scope.departmentId : null
  }));
}

export function getAssignmentScopeValidationError(value: OrganizationScope[]): string | null {
  if (value.some(scope => scope.scopeType === "Tenant")) {
    return value.length === 1
      ? null
      : "Tenant-wide scope cannot be combined with hospital or department scopes.";
  }

  // Required-field validation is handled by isValidAssignmentScopes. Do not
  // show a duplicate-scope conflict while a Department directory is loading.
  if (value.some(scope => !scope.hospitalId ||
    (scope.scopeType === "Department" && !scope.departmentId))) return null;

  const scopeKeys = value.map(scope => scope.scopeType === "Hospital"
    ? "Hospital:" + scope.hospitalId
    : "Department:" + scope.hospitalId + ":" + scope.departmentId);
  if (new Set(scopeKeys).size !== scopeKeys.length) {
    return "Duplicate organization scopes are not allowed. Remove the repeated hospital or department scope.";
  }

  const hospitalIds = new Set(value
    .filter(scope => scope.scopeType === "Hospital")
    .map(scope => scope.hospitalId));
  if (value.some(scope => scope.scopeType === "Department" && hospitalIds.has(scope.hospitalId))) {
    return "A department scope is redundant when its hospital scope is already assigned. Remove either the hospital scope or the department scopes for that hospital.";
  }

  return null;
}

function isValidAssignmentScopes(value: OrganizationScope[]): boolean {
  if (value.length === 0 || value.length > 25) return false;
  if (value.some(scope => scope.scopeType === "Tenant")) return value.length === 1;
  const requiredFieldsPresent = value.every(scope => scope.scopeType === "Hospital"
    ? !!scope.hospitalId
    : !!scope.hospitalId && !!scope.departmentId);
  return requiredFieldsPresent && getAssignmentScopeValidationError(value) === null;
}

const HOSPITAL_ADMIN_SCOPE_ERROR =
  "HospitalAdmin must be assigned to exactly one Hospital. Tenant-wide, department-only and multi-Hospital scopes are not allowed.";

export function getRoleAssignmentScopeValidationError(
  roleCode: string,
  value: OrganizationScope[]
): string | null {
  if (roleCode === "HospitalAdmin") {
    return value.length === 1 &&
      value[0].scopeType === "Hospital" &&
      !!value[0].hospitalId
      ? null
      : HOSPITAL_ADMIN_SCOPE_ERROR;
  }

  return isValidAssignmentScopes(value)
    ? null
    : "Complete at least one valid organization scope.";
}

export function isValidRoleAssignmentScopes(roleCode: string, value: OrganizationScope[]): boolean {
  return getRoleAssignmentScopeValidationError(roleCode, value) === null;
}

function scopeTypesForRole(
  roleCode: string,
  allowedScopeTypes: OrganizationScope["scopeType"][],
  existingScopes: OrganizationScope[] = []
): OrganizationScope["scopeType"][] {
  if (roleCode !== "HospitalAdmin") return allowedScopeTypes;
  const hospitalAdminScopeTypes: OrganizationScope["scopeType"][] = [
    "Hospital",
    ...existingScopes
      .map(scope => scope.scopeType)
      .filter(scopeType => scopeType !== "Hospital")
  ];
  return hospitalAdminScopeTypes.filter(
    (scopeType, index, all) => all.indexOf(scopeType) === index
  );
}

function defaultScopesForRole(
  roleCode: string,
  adminScopes: OrganizationScope[],
  allowedScopeTypes: OrganizationScope["scopeType"][],
  hospitals: Hospital[]
): OrganizationScope[] {
  if (roleCode === "HospitalAdmin") {
    const delegatedHospital = adminScopes.find(scope => scope.scopeType === "Hospital");
    return [createScope("Hospital", delegatedHospital?.hospitalId ?? hospitals[0]?.id ?? null)];
  }
  return defaultInvitationScopes(adminScopes, allowedScopeTypes, hospitals);
}

function formatAssignmentDate(value: string | null): string {
  if (!value) return "No end date";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

interface AssignmentManagerProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  membership: TenantMembership;
  roleOptions: TenantRole[];
  adminScopes: OrganizationScope[];
  hospitals: Hospital[];
  departmentsByHospital: Record<string, Department[]>;
  departmentLoads: string[];
  departmentErrorsByHospital: Record<string, string>;
  onLoadDepartments: (hospitalId: string) => void;
  onBusyChange: (busy: boolean) => void;
  onMembershipChanged: () => Promise<void>;
  onMultipleAssignmentsChange: (membershipId: string, multiple: boolean) => void;
}

function TenantRoleAssignmentManagement({
  baseUrl, accessToken, tenantId, membership, roleOptions, adminScopes, hospitals,
  departmentsByHospital, departmentLoads, departmentErrorsByHospital, onLoadDepartments, onBusyChange, onMembershipChanged,
  onMultipleAssignmentsChange
}: AssignmentManagerProps) {
  const [expanded, setExpanded] = useState(false);
  const [assignments, setAssignments] = useState<TenantRoleAssignment[]>([]);
  const [loadingAssignments, setLoadingAssignments] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newScopes, setNewScopes] = useState<OrganizationScope[]>([]);
  const [newReason, setNewReason] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");
  const [effectiveUntil, setEffectiveUntil] = useState("");
  const [editingAssignmentId, setEditingAssignmentId] = useState("");
  const [editingScopes, setEditingScopes] = useState<OrganizationScope[]>([]);
  const [editingReason, setEditingReason] = useState("");
  const [lifecycleTarget, setLifecycleTarget] = useState<{ assignment: TenantRoleAssignment; action: "revoke" | "expire" } | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState("");
  const [historyAssignmentId, setHistoryAssignmentId] = useState("");
  const [historyByAssignment, setHistoryByAssignment] = useState<Record<string, Page<TenantRoleAssignmentAudit>>>({});
  const [historyLoadingId, setHistoryLoadingId] = useState("");
  const [historyError, setHistoryError] = useState("");
  const assignmentLoadRequestId = useRef(0);

  const allowedScopeTypes = useMemo<OrganizationScope["scopeType"][]>(() => {
    const tenantWide = adminScopes.some(scope => scope.scopeType === "Tenant");
    const hospitalScoped = adminScopes.some(scope => scope.scopeType === "Hospital");
    return tenantWide ? ["Tenant", "Hospital", "Department"]
      : hospitalScoped ? ["Hospital", "Department"] : ["Department"];
  }, [adminScopes]);

  async function loadAssignments() {
    const requestId = ++assignmentLoadRequestId.current;
    setLoadingAssignments(true);
    setError("");
    try {
      const result = await listTenantRoleAssignments(baseUrl, accessToken, tenantId, membership.id);
      // Only the most recently requested snapshot may update the workspace.
      // An earlier initial load can finish after a post-mutation refresh.
      if (requestId !== assignmentLoadRequestId.current) return;
      setAssignments(result);
      onMultipleAssignmentsChange(
        membership.id,
        result.filter(item => item.status === "Active").length > 1
      );
    } catch (cause) {
      if (requestId === assignmentLoadRequestId.current) setError(getErrorMessage(cause));
    } finally {
      if (requestId === assignmentLoadRequestId.current) setLoadingAssignments(false);
    }
  }

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    const requestId = ++assignmentLoadRequestId.current;
    setLoadingAssignments(true);
    listTenantRoleAssignments(baseUrl, accessToken, tenantId, membership.id)
      .then(result => {
        if (!active || requestId !== assignmentLoadRequestId.current) return;
        setAssignments(result);
        onMultipleAssignmentsChange(
          membership.id,
          result.filter(item => item.status === "Active").length > 1
        );
      })
      .catch(cause => {
        if (active && requestId === assignmentLoadRequestId.current) {
          setError(getErrorMessage(cause));
        }
      })
      .finally(() => {
        if (active && requestId === assignmentLoadRequestId.current) setLoadingAssignments(false);
      });
    return () => {
      active = false;
      if (requestId === assignmentLoadRequestId.current) assignmentLoadRequestId.current++;
    };
  }, [expanded, baseUrl, accessToken, tenantId, membership.id]);

  useEffect(() => {
    if (newScopes.length) return;
    const type: OrganizationScope["scopeType"] = allowedScopeTypes.includes("Hospital")
      ? "Hospital"
      : allowedScopeTypes.includes("Department") ? "Department" : "Tenant";
    const firstDepartment = adminScopes.find(scope => scope.scopeType === "Department");
    setNewScopes([{
      scopeType: type,
      hospitalId: type === "Tenant" ? null : hospitals[0]?.id ?? firstDepartment?.hospitalId ?? null,
      departmentId: type === "Department" ? firstDepartment?.departmentId ?? null : null
    }]);
  }, [newScopes.length, allowedScopeTypes, adminScopes, hospitals]);

  const availableRoles = roleOptions.filter(role =>
    role.isActive && !assignments.some(assignment =>
      assignment.status === "Active" && assignment.roleCode === role.code));

  async function runAssignmentAction(action: () => Promise<unknown>, message: string) {
    setSaving(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      await action();
      await loadAssignments();
      await onMembershipChanged();
      setSuccess(message);
      setEditingAssignmentId("");
      setLifecycleTarget(null);
      setLifecycleReason("");
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }

  async function submitNewAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const scopeError = getRoleAssignmentScopeValidationError(newRoleCode, newScopes);
    if (!newRoleCode || scopeError || newReason.trim().length < 3) {
      setError(scopeError ?? "Choose a role, complete at least one valid scope, and enter a reason of at least 3 characters.");
      return;
    }
    const toIso = (value: string): string | null => {
      if (!value) return null;
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    };
    if ((effectiveFrom && !toIso(effectiveFrom)) || (effectiveUntil && !toIso(effectiveUntil))) {
      setError("Enter valid effective dates.");
      return;
    }
    const start = toIso(effectiveFrom);
    const end = toIso(effectiveUntil);
    if (start && end && new Date(end) <= new Date(start)) {
      setError("The assignment end must be later than its start.");
      return;
    }
    await runAssignmentAction(
      () => createTenantRoleAssignment(baseUrl, accessToken, tenantId, membership.id, {
        roleCode: newRoleCode,
        scopes: toAssignmentScopeInputs(newScopes),
        effectiveFromUtc: start,
        effectiveUntilUtc: end,
        reason: newReason.trim()
      }),
      "Role assignment created."
    );
    setNewRoleCode("");
    setNewReason("");
    setEffectiveFrom("");
    setEffectiveUntil("");
  }

  function beginScopeEdit(assignment: TenantRoleAssignment) {
    setEditingAssignmentId(assignment.id);
    setEditingScopes(assignment.scopes.map(scope => ({ ...scope })));
    setEditingReason("");
    setLifecycleTarget(null);
    setError("");
    setSuccess("");
  }

  async function submitScopeEdit(event: FormEvent<HTMLFormElement>, assignment: TenantRoleAssignment) {
    event.preventDefault();
    const scopeError = getRoleAssignmentScopeValidationError(assignment.roleCode, editingScopes);
    if (scopeError || editingReason.trim().length < 3) {
      setError(scopeError ?? "Complete at least one valid scope and enter a reason of at least 3 characters.");
      return;
    }
    await runAssignmentAction(
      () => updateTenantRoleAssignmentScopes(
        baseUrl, accessToken, tenantId, membership.id, assignment.id,
        { scopes: toAssignmentScopeInputs(editingScopes), reason: editingReason.trim() }
      ),
      "Role assignment scopes updated."
    );
  }

  async function confirmLifecycleAction() {
    if (!lifecycleTarget || lifecycleReason.trim().length < 3) {
      setError("Enter a reason of at least 3 characters.");
      return;
    }
    const target = lifecycleTarget;
    await runAssignmentAction(
      () => target.action === "revoke"
        ? revokeTenantRoleAssignment(baseUrl, accessToken, tenantId, membership.id, target.assignment.id, lifecycleReason.trim())
        : expireTenantRoleAssignment(baseUrl, accessToken, tenantId, membership.id, target.assignment.id, lifecycleReason.trim()),
      target.action === "revoke" ? "Role assignment revoked." : "Role assignment marked expired."
    );
  }

  async function loadAssignmentHistory(assignmentId: string, page: number) {
    setHistoryError("");
    setHistoryLoadingId(assignmentId);
    try {
      const result = await listTenantRoleAssignmentHistory(
        baseUrl, accessToken, tenantId, membership.id, assignmentId, page
      );
      setHistoryByAssignment(current => ({ ...current, [assignmentId]: result }));
    } catch (cause) {
      setHistoryError(getErrorMessage(cause));
    } finally {
      setHistoryLoadingId("");
    }
  }

  function toggleAssignmentHistory(assignmentId: string) {
    if (historyAssignmentId === assignmentId) {
      setHistoryAssignmentId("");
      setHistoryError("");
      return;
    }
    setHistoryAssignmentId(assignmentId);
    void loadAssignmentHistory(assignmentId, historyByAssignment[assignmentId]?.page ?? 1);
  }

  function describeScope(scope: OrganizationScope): string {
    return formatScope(scope, hospitals, departmentsByHospital);
  }

  const activeCount = assignments.filter(item => item.status === "Active").length;

  return <div className="membership-role-assignment-panel">
    <div className="membership-panel-heading">
      <div>
        <strong>Role assignments</strong>
        <p className="helper-text">Each role has its own hospital or department scope. A role cannot borrow another role's scope.</p>
      </div>
      <button type="button" className="clinical-secondary" onClick={() => setExpanded(value => !value)} disabled={saving}>
        {expanded ? "Hide assignments" : "Manage role assignments"}
      </button>
    </div>
    {expanded && <>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
      {loadingAssignments ? <p className="inline-status" role="status">Loading role assignments…</p> : assignments.length === 0
        ? <p className="inline-status">No role assignments were returned for this membership. Ask an administrator to review its access configuration.</p>
        : <div className="membership-role-assignment-list">
          {assignments.map(assignment => {
            const role = roleOptions.find(item => item.code === assignment.roleCode);
            const hasExpiredByDate = assignment.status === "Active" && !!assignment.effectiveUntilUtc &&
              new Date(assignment.effectiveUntilUtc).getTime() <= Date.now();
            return <div className="membership-role-assignment-row" key={assignment.id}>
              <div className="membership-card-main">
                <div>
                  <strong>{role?.name ?? assignment.roleCode}</strong>
                  <small>{assignment.roleCode} · {assignment.id.slice(0, 8)}</small>
                </div>
                <span className={assignment.status === "Active" && !hasExpiredByDate
                  ? "membership-status membership-status-active"
                  : "membership-status membership-status-inactive"}>
                  {hasExpiredByDate ? "Effective period ended" : assignment.status}
                </span>
              </div>
              <div className="membership-card-meta">
                <span>{assignment.scopes.map(describeScope).join(" · ")}</span>
                <span>From {formatAssignmentDate(assignment.effectiveFromUtc)} · Until {formatAssignmentDate(assignment.effectiveUntilUtc)}</span>
              </div>
              {assignment.reason && <small className="helper-text">Reason: {assignment.reason}</small>}
              <div className="membership-actions">
                <button type="button" className="clinical-secondary"
                  aria-expanded={historyAssignmentId === assignment.id}
                  onClick={() => void toggleAssignmentHistory(assignment.id)}
                  disabled={saving || historyLoadingId === assignment.id}>
                  {historyLoadingId === assignment.id ? "Loading history…" :
                    historyAssignmentId === assignment.id ? "Hide access history" : "View access history"}
                </button>
              </div>
              {historyAssignmentId === assignment.id && <section className="membership-assignment-history"
                aria-label={`${assignment.roleCode} access history`}>
                {historyError && <p className="inline-error" role="alert">{historyError}</p>}
                {historyLoadingId === assignment.id ? <p className="inline-status" role="status">Loading access history…</p> :
                  (historyByAssignment[assignment.id]?.items ?? []).length === 0
                    ? <p className="inline-status">No recorded changes for this role assignment.</p>
                    : <ol className="membership-history-list">
                      {(historyByAssignment[assignment.id]?.items ?? []).map(entry => (
                        <li key={entry.id} className="membership-history-entry">
                          <div className="membership-card-main">
                            <strong>{entry.action}</strong>
                            <small>{new Date(entry.changedAtUtc).toLocaleString()}</small>
                          </div>
                          <p>{entry.reason}</p>
                          <small className="helper-text">Changed by: {entry.actorSubject ?? "System"}</small>
                          {entry.previousState && <p className="helper-text">
                            Before: {entry.previousState.roleCode} · {entry.previousState.status} · {entry.previousState.scopes.map(describeScope).join(", ")}
                          </p>}
                          <p className="helper-text">
                            After: {entry.newState.roleCode} · {entry.newState.status} · {entry.newState.scopes.map(describeScope).join(", ")}
                          </p>
                        </li>
                      ))}
                    </ol>}
                {(historyByAssignment[assignment.id]?.totalPages ?? 0) > 1 && <nav className="membership-history-pagination"
                  aria-label={`${assignment.roleCode} access history pages`}>
                  <button type="button" className="clinical-secondary"
                    aria-label="Previous history page"
                    onClick={() => void loadAssignmentHistory(assignment.id, historyByAssignment[assignment.id].page - 1)}
                    disabled={saving || historyLoadingId === assignment.id || historyByAssignment[assignment.id].page <= 1}>
                    Previous
                  </button>
                  <span className="helper-text" role="status">
                    Page {historyByAssignment[assignment.id].page} of {historyByAssignment[assignment.id].totalPages}
                    {" · "}{historyByAssignment[assignment.id].totalCount} changes
                  </span>
                  <button type="button" className="clinical-secondary"
                    aria-label="Next history page"
                    onClick={() => void loadAssignmentHistory(assignment.id, historyByAssignment[assignment.id].page + 1)}
                    disabled={saving || historyLoadingId === assignment.id ||
                      historyByAssignment[assignment.id].page >= historyByAssignment[assignment.id].totalPages}>
                    Next
                  </button>
                </nav>}
              </section>}
              {editingAssignmentId === assignment.id ? <form className="membership-edit-form" onSubmit={event => submitScopeEdit(event, assignment)}>
                <div className="membership-scope-section">
                  <strong>New assignment scopes</strong>
                  <ScopeEditor value={editingScopes} onChange={setEditingScopes}
                    allowedScopeTypes={scopeTypesForRole(assignment.roleCode, allowedScopeTypes, assignment.scopes)}
                    maxScopes={assignment.roleCode === "HospitalAdmin" ? 1 : 25}
                    hospitals={hospitals} departmentsByHospital={departmentsByHospital}
                    departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={onLoadDepartments} disabled={saving} idPrefix={`assignment-edit-${assignment.id}`}/>
                  {assignment.roleCode === "HospitalAdmin" && <p className="helper-text">{HOSPITAL_ADMIN_SCOPE_ERROR}</p>}
                </div>
                <div>
                  <label htmlFor={`assignment-edit-reason-${assignment.id}`}>Reason for scope change *</label>
                  <textarea id={`assignment-edit-reason-${assignment.id}`} value={editingReason}
                    onChange={event => setEditingReason(event.target.value)} minLength={3} maxLength={500} rows={2} required disabled={saving}/>
                </div>
                <div className="membership-form-actions">
                  <button type="submit" disabled={saving || !isValidRoleAssignmentScopes(assignment.roleCode, editingScopes) || editingReason.trim().length < 3}>Save scope changes</button>
                  <button type="button" className="clinical-secondary" onClick={() => setEditingAssignmentId("")} disabled={saving}>Cancel</button>
                </div>
              </form> : null}
              {lifecycleTarget?.assignment.id === assignment.id && <div className="membership-confirm" role="group" aria-label={`${assignment.roleCode} assignment lifecycle confirmation`}>
                <label htmlFor={`assignment-lifecycle-reason-${assignment.id}`}>Reason *</label>
                <textarea id={`assignment-lifecycle-reason-${assignment.id}`} value={lifecycleReason}
                  onChange={event => setLifecycleReason(event.target.value)} minLength={3} maxLength={500} rows={2} disabled={saving}/>
                <div className="membership-form-actions">
                  <button type="button" className={lifecycleTarget.action === "revoke" ? "queue-action-danger" : ""}
                    onClick={confirmLifecycleAction} disabled={saving || lifecycleReason.trim().length < 3}>
                    Confirm {lifecycleTarget.action}
                  </button>
                  <button type="button" className="clinical-secondary" onClick={() => setLifecycleTarget(null)} disabled={saving}>Cancel</button>
                </div>
              </div>}
              {assignment.status === "Active" && membership.isActive && <div className="membership-actions">
                <button type="button" className="clinical-secondary" onClick={() => beginScopeEdit(assignment)} disabled={saving || !!editingAssignmentId}>Edit scope</button>
                <button type="button" className="queue-action-danger" onClick={() => {setLifecycleTarget({assignment,action:"revoke"});setLifecycleReason("");setEditingAssignmentId("");}} disabled={saving || !!lifecycleTarget}>Revoke role</button>
                {hasExpiredByDate && <button type="button" className="clinical-secondary" onClick={() => {setLifecycleTarget({assignment,action:"expire"});setLifecycleReason("");}} disabled={saving || !!lifecycleTarget}>Mark expired</button>}
              </div>}
            </div>;
          })}
        </div>}
      {membership.isActive && <form className="membership-edit-form membership-assignment-create-form" onSubmit={submitNewAssignment}>
        <div className="membership-panel-heading"><div><h4>Add another role</h4><p className="helper-text">This adds a separate assignment; it does not replace the membership's existing roles.</p></div></div>
        <div>
          <label htmlFor={`assignment-role-${membership.id}`}>Role *</label>
          <select id={`assignment-role-${membership.id}`} value={newRoleCode} onChange={event => {
            const roleCode = event.target.value;
            setNewRoleCode(roleCode);
            if (roleCode === "HospitalAdmin") {
              setNewScopes(defaultScopesForRole(roleCode, adminScopes, allowedScopeTypes, hospitals));
            }
          }} disabled={saving || availableRoles.length === 0}>
            <option value="">Choose a role</option>
            {availableRoles.map(role => <option key={role.code} value={role.code}>{role.name} · {role.code}</option>)}
          </select>
          {availableRoles.length === 0 && <small className="helper-text">No additional active roles are available to assign.</small>}
        </div>
        <div className="membership-scope-section">
          <strong>Role scope</strong>
          <ScopeEditor value={newScopes} onChange={setNewScopes}
            allowedScopeTypes={scopeTypesForRole(newRoleCode, allowedScopeTypes)}
            maxScopes={newRoleCode === "HospitalAdmin" ? 1 : 25}
            hospitals={hospitals} departmentsByHospital={departmentsByHospital}
            departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={onLoadDepartments} disabled={saving} idPrefix={`assignment-create-${membership.id}`}/>
          {newRoleCode === "HospitalAdmin" && <p className="helper-text">{HOSPITAL_ADMIN_SCOPE_ERROR}</p>}
        </div>
        <div className="tenant-role-fields">
          <div>
            <label htmlFor={`assignment-effective-from-${membership.id}`}>Effective from (optional)</label>
            <input id={`assignment-effective-from-${membership.id}`} type="datetime-local" value={effectiveFrom}
              onChange={event => setEffectiveFrom(event.target.value)} disabled={saving}/>
          </div>
          <div>
            <label htmlFor={`assignment-effective-until-${membership.id}`}>Effective until (optional)</label>
            <input id={`assignment-effective-until-${membership.id}`} type="datetime-local" value={effectiveUntil}
              onChange={event => setEffectiveUntil(event.target.value)} disabled={saving}/>
          </div>
        </div>
        <div>
          <label htmlFor={`assignment-create-reason-${membership.id}`}>Reason *</label>
          <textarea id={`assignment-create-reason-${membership.id}`} value={newReason}
            onChange={event => setNewReason(event.target.value)} minLength={3} maxLength={500} rows={2} required disabled={saving}/>
        </div>
        <div className="membership-form-actions">
          <button type="submit" disabled={saving || !newRoleCode || !isValidRoleAssignmentScopes(newRoleCode, newScopes) || newReason.trim().length < 3}>Add role assignment</button>
          <button type="button" className="clinical-secondary" onClick={loadAssignments} disabled={loadingAssignments || saving}>Refresh assignments</button>
        </div>
      </form>}
      <p className="helper-text">Membership status remains separate from role-assignment status. Deactivating a membership blocks all assignments; revoking one role does not deactivate the user's other roles.</p>
      {activeCount > 1 && <p className="inline-status">This membership has multiple active assignments. Use the controls above; the legacy single-role editor is locked to prevent changing the wrong scope.</p>}
    </>}
  </div>;
}

interface InvitationRoleDraft {
  roleCode: string;
  scopes: OrganizationScope[];
  effectiveFromLocal: string;
  effectiveUntilLocal: string;
}

interface InvitationManagerProps {
  isActive: boolean;
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  roleOptions: TenantRole[];
  allowedScopeTypes: OrganizationScope["scopeType"][];
  adminScopes: OrganizationScope[];
  hospitals: Hospital[];
  departmentsByHospital: Record<string, Department[]>;
  departmentLoads: string[];
  departmentErrorsByHospital: Record<string, string>;
  onLoadDepartments: (hospitalId: string) => void;
  onBusyChange: (busy: boolean) => void;
}

function describeInvitationDeliveryStatus(status: string): string {
  switch (status) {
    case "NotConfigured":
      return "Email delivery is not configured; no email was sent.";
    case "DevelopmentHandOff":
      return "Development-only hand-off; no email was sent.";
    default:
      return `Delivery status: ${status}`;
  }
}
function getInvitationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "The invitation changed or a requested role is no longer assignable. Refresh and review the invitation.";
    return error.message;
  }
  return error instanceof Error ? error.message : "The invitation request could not be completed.";
}

function defaultInvitationScopes(
  adminScopes: OrganizationScope[],
  allowedScopeTypes: OrganizationScope["scopeType"][],
  hospitals: Hospital[]
): OrganizationScope[] {
  const delegatedDepartment = adminScopes.find(scope => scope.scopeType === "Department");
  if (delegatedDepartment) return [{ ...delegatedDepartment }];
  const delegatedHospital = adminScopes.find(scope => scope.scopeType === "Hospital");
  if (delegatedHospital) return [{ ...delegatedHospital }];
  if (hospitals[0]?.id && allowedScopeTypes.includes("Hospital")) {
    return [{ scopeType: "Hospital", hospitalId: hospitals[0].id, departmentId: null }];
  }
  return allowedScopeTypes.includes("Tenant") ? [createScope("Tenant")] : [];
}

function localDateTimeToIso(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function TenantInvitationManagement({
  isActive, baseUrl, accessToken, tenantId, roleOptions, allowedScopeTypes, adminScopes,
  hospitals, departmentsByHospital, departmentLoads, departmentErrorsByHospital, onLoadDepartments, onBusyChange
}: InvitationManagerProps) {
  const [invitations, setInvitations] = useState<TenantInvitation[]>([]);
  const [invitationPage, setInvitationPage] = useState(1);
  const [invitationTotalPages, setInvitationTotalPages] = useState(0);
  const [invitationTotalCount, setInvitationTotalCount] = useState(0);
  const [loadingMoreInvitations, setLoadingMoreInvitations] = useState(false);
  const invitationLoadMoreLock = useRef(false);
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [expiresAtLocal, setExpiresAtLocal] = useState("");
  const [draftRoles, setDraftRoles] = useState<InvitationRoleDraft[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [createdSecret, setCreatedSecret] = useState("");
  const [createdInvitationId, setCreatedInvitationId] = useState("");
  const [lifecycleReasons, setLifecycleReasons] = useState<Record<string, string>>({});

  const invitationScopeKey = draftRoles
    .flatMap(role => role.scopes)
    .filter(scope => scope.scopeType === "Department" && scope.hospitalId)
    .map(scope => scope.hospitalId!)
    .filter((id, index, all) => all.indexOf(id) === index)
    .sort()
    .join("|");

  async function refreshInvitations() {
    setLoading(true);
    setError("");
    try {
      const result = await listTenantInvitations(baseUrl, accessToken, tenantId, 1);
      setInvitations(result.items);
      setInvitationPage(result.page);
      setInvitationTotalPages(result.totalPages);
      setInvitationTotalCount(result.totalCount);
    } catch (cause) {
      setError(getInvitationErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    setLoading(true);
    listTenantInvitations(baseUrl, accessToken, tenantId, 1)
      .then(result => {
        if (!active) return;
        setInvitations(result.items);
        setInvitationPage(result.page);
        setInvitationTotalPages(result.totalPages);
        setInvitationTotalCount(result.totalCount);
      })
      .catch(cause => { if (active) setError(getInvitationErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isActive, baseUrl, accessToken, tenantId]);

  async function loadMoreInvitations() {
    if (invitationLoadMoreLock.current || loading || busy || invitationPage >= invitationTotalPages) return;
    invitationLoadMoreLock.current = true;
    setLoadingMoreInvitations(true);
    setError("");
    try {
      const result = await listTenantInvitations(baseUrl, accessToken, tenantId, invitationPage + 1);
      setInvitations(current => {
        const seenIds = new Set(current.map(invitation => invitation.id));
        const additions = result.items.filter(invitation => {
          if (seenIds.has(invitation.id)) return false;
          seenIds.add(invitation.id);
          return true;
        });
        return [...current, ...additions];
      });
      setInvitationPage(result.page);
      setInvitationTotalPages(result.totalPages);
      setInvitationTotalCount(result.totalCount);
    } catch (cause) {
      setError(getInvitationErrorMessage(cause));
    } finally {
      invitationLoadMoreLock.current = false;
      setLoadingMoreInvitations(false);
    }
  }

  useEffect(() => {
    if (draftRoles.length > 0 || roleOptions.filter(role => role.isActive).length === 0) return;
    const roleCode = chooseLeastPrivilegeRole(roleOptions);
    setDraftRoles([{
      roleCode,
      scopes: defaultScopesForRole(roleCode, adminScopes, allowedScopeTypes, hospitals),
      effectiveFromLocal: "",
      effectiveUntilLocal: ""
    }]);
  }, [draftRoles.length, roleOptions, adminScopes, allowedScopeTypes, hospitals]);

  useEffect(() => {
    if (!isActive) return;
    invitationScopeKey.split("|").filter(Boolean).forEach(id => onLoadDepartments(id));
  }, [isActive, invitationScopeKey, onLoadDepartments]);

  function updateDraftRole(index: number, patch: Partial<InvitationRoleDraft>) {
    setDraftRoles(current => current.map((item, position) => {
      if (position !== index) return item;
      const next = { ...item, ...patch };
      if (patch.roleCode === "HospitalAdmin" && item.roleCode !== "HospitalAdmin") {
        next.scopes = defaultScopesForRole("HospitalAdmin", adminScopes, allowedScopeTypes, hospitals);
      }
      return next;
    }));
  }

  function addDraftRole() {
    if (draftRoles.length >= 10) return;
    const selected = new Set(draftRoles.map(item => item.roleCode));
    const nextRole = roleOptions
      .filter(role => role.isActive && !selected.has(role.code))
      .sort((left, right) => left.permissionCodes.length - right.permissionCodes.length ||
        left.name.localeCompare(right.name))[0];
    if (!nextRole) return;
    setDraftRoles(current => [...current, {
      roleCode: nextRole.code,
      scopes: defaultScopesForRole(nextRole.code, adminScopes, allowedScopeTypes, hospitals),
      effectiveFromLocal: "",
      effectiveUntilLocal: ""
    }]);
  }

  function removeDraftRole(index: number) {
    setDraftRoles(current => current.filter((_, position) => position !== index));
  }

  async function submitInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid invitation email address.");
      return;
    }
    if (reason.trim().length < 3 || draftRoles.length < 1 || draftRoles.length > 10) {
      setError("Enter a reason and request between one and ten role assignments.");
      return;
    }
    const invalidRoleScope = draftRoles
      .map(role => getRoleAssignmentScopeValidationError(role.roleCode, role.scopes))
      .find(message => message !== null);
    if (draftRoles.some(role => !role.roleCode) || invalidRoleScope) {
      setError(invalidRoleScope ?? "Choose a role and complete valid organization scopes for each assignment.");
      return;
    }
    if (new Set(draftRoles.map(role => role.roleCode)).size !== draftRoles.length) {
      setError("Each role can be requested only once per invitation.");
      return;
    }

    const assignments = draftRoles.map(role => {
      const effectiveFromUtc = localDateTimeToIso(role.effectiveFromLocal);
      const effectiveUntilUtc = localDateTimeToIso(role.effectiveUntilLocal);
      return {
        roleCode: role.roleCode,
        scopes: toAssignmentScopeInputs(role.scopes),
        effectiveFromUtc,
        effectiveUntilUtc
      };
    });
    if (draftRoles.some((role, index) =>
      (role.effectiveFromLocal && !assignments[index].effectiveFromUtc) ||
      (role.effectiveUntilLocal && !assignments[index].effectiveUntilUtc) ||
      (assignments[index].effectiveFromUtc && assignments[index].effectiveUntilUtc &&
        new Date(assignments[index].effectiveUntilUtc!) <= new Date(assignments[index].effectiveFromUtc!)))) {
      setError("Review the role assignment effective dates. End dates must be later than start dates.");
      return;
    }
    const expiresAtUtc = localDateTimeToIso(expiresAtLocal);
    if (expiresAtLocal && !expiresAtUtc) {
      setError("Enter a valid invitation expiry date.");
      return;
    }

    const input: TenantInvitationCreateInput = {
      invitedEmail: normalizedEmail,
      roleAssignments: assignments,
      expiresAtUtc,
      reason: reason.trim(),
      idempotencyKey: crypto.randomUUID()
    };

    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    setCreatedSecret("");
    setCreatedInvitationId("");
    try {
      const created = await createTenantInvitation(baseUrl, accessToken, tenantId, input);
      setCreatedInvitationId(created.id);
      setCreatedSecret(created.localSecret ?? "");
      setSuccess(created.deliveryStatus === "DevelopmentHandOff"
        ? "Invitation created. Copy the one-time development hand-off secret now."
        : "Invitation created. No email was sent because a delivery provider is not configured.");
      setEmail("");
      setReason("");
      setExpiresAtLocal("");
      const roleCode = chooseLeastPrivilegeRole(roleOptions);
      setDraftRoles([{
        roleCode,
        scopes: defaultScopesForRole(roleCode, adminScopes, allowedScopeTypes, hospitals),
        effectiveFromLocal: "",
        effectiveUntilLocal: ""
      }]);
      await refreshInvitations();
    } catch (cause) {
      setError(getInvitationErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function runInvitationAction(
    invitation: TenantInvitation,
    action: "resend" | "revoke" | "expire"
  ) {
    const actionReason = lifecycleReasons[invitation.id]?.trim() ?? "";
    if (action !== "expire" && actionReason.length < 3) {
      setError("Enter a reason of at least 3 characters before resending or revoking.");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      if (action === "resend") {
        const result = await resendTenantInvitation(baseUrl, accessToken, tenantId, invitation.id, actionReason);
        setCreatedInvitationId(result.id);
        setCreatedSecret(result.localSecret ?? "");
        setSuccess(result.deliveryStatus === "DevelopmentHandOff"
          ? "Invitation resent. Copy the new one-time development hand-off secret now."
          : "Invitation resent. No email was sent because a delivery provider is not configured.");
      } else if (action === "revoke") {
        await revokeTenantInvitation(baseUrl, accessToken, tenantId, invitation.id, actionReason);
        setSuccess("Invitation revoked.");
      } else {
        await expireTenantInvitation(baseUrl, accessToken, tenantId, invitation.id);
        setSuccess("Invitation marked expired.");
      }
      setLifecycleReasons(current => ({ ...current, [invitation.id]: "" }));
      await refreshInvitations();
    } catch (cause) {
      setError(getInvitationErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  const activeRoles = roleOptions.filter(role => role.isActive);
  const availableAdditionalRoles = activeRoles.filter(role =>
    !draftRoles.some(draft => draft.roleCode === role.code));

  return <div className="search-panel invitation-panel" id="tenant-invitations">
    <div className="membership-panel-heading">
      <div>
        <h3>Invitations</h3>
        <p className="helper-text">Invite by verified email and assign multiple roles with independent organization scopes. Email delivery is not configured in this environment.</p>
      </div>
      <button type="button" className="clinical-secondary" onClick={refreshInvitations} disabled={loading || busy}>Refresh</button>
    </div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {success && <p className="registration-success" role="status">{success}</p>}
    <form className="invitation-create-form" onSubmit={submitInvitation}>
      <div>
        <label htmlFor="tenant-invitation-email">Invitee email *</label>
        <input id="tenant-invitation-email" type="email" value={email} onChange={event => setEmail(event.target.value)}
          maxLength={254} autoComplete="email" required disabled={busy}/>
      </div>
      <div>
        <label htmlFor="tenant-invitation-expires">Invitation expiry (optional)</label>
        <input id="tenant-invitation-expires" type="datetime-local" value={expiresAtLocal}
          onChange={event => setExpiresAtLocal(event.target.value)} disabled={busy}/>
        <small>Default expiry is applied by the API when left blank.</small>
      </div>
      <div className="invitation-role-list">
        <div className="membership-panel-heading">
          <div><strong>Requested role assignments</strong><p className="helper-text">Each role keeps its own permissions, hospital and department scopes.</p></div>
          <button type="button" className="clinical-secondary" onClick={addDraftRole}
            disabled={busy || draftRoles.length >= 10 || availableAdditionalRoles.length === 0}>Add role</button>
        </div>
        {draftRoles.map((draft, index) => (
          <div className="invitation-role-card" key={index}>
            <div className="invitation-role-heading">
              <label htmlFor={`invitation-role-${index}`}>Role {index + 1}</label>
              {draftRoles.length > 1 && <button type="button" className="queue-action-danger"
                onClick={() => removeDraftRole(index)} disabled={busy}>Remove</button>}
            </div>
            <select id={`invitation-role-${index}`} value={draft.roleCode}
              onChange={event => updateDraftRole(index, { roleCode: event.target.value })}
              disabled={busy || activeRoles.length === 0}>
              <option value="">Choose role</option>
              {activeRoles.map(role => <option key={role.code} value={role.code}
                disabled={draftRoles.some((item, position) => position !== index && item.roleCode === role.code)}>
                {role.name}
              </option>)}
            </select>
            {roleGuidanceText(draft.roleCode) && (
              <p className="helper-text">{roleGuidanceText(draft.roleCode)}</p>
            )}
            {!activeRoles.some(role => role.code === "ClinicalUser") && (
              <p className="helper-text">
                Looking for <strong>Doctor / Clinician</strong> (<code>ClinicalUser</code>)? Clinical role assignment requires a <strong>TenantAdmin</strong> account (<code>membership.role.assign.clinical-system</code>).
              </p>
            )}
            <div className="membership-scope-section">
              <strong>Organization scope for {draft.roleCode || "this role"}</strong>
              <ScopeEditor value={draft.scopes}
                onChange={scopes => updateDraftRole(index, { scopes })}
                allowedScopeTypes={scopeTypesForRole(draft.roleCode, allowedScopeTypes)}
                maxScopes={draft.roleCode === "HospitalAdmin" ? 1 : 25}
                hospitals={hospitals}
                departmentsByHospital={departmentsByHospital}
                departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={onLoadDepartments}
                disabled={busy}
                idPrefix={`invitation-role-${index}`}/>
              {draft.roleCode === "HospitalAdmin" && <p className="helper-text">{HOSPITAL_ADMIN_SCOPE_ERROR}</p>}
            </div>
            <div className="invitation-effective-dates">
              <div><label htmlFor={`invitation-start-${index}`}>Effective from (optional)</label>
                <input id={`invitation-start-${index}`} type="datetime-local" value={draft.effectiveFromLocal}
                  onChange={event => updateDraftRole(index, { effectiveFromLocal: event.target.value })} disabled={busy}/></div>
              <div><label htmlFor={`invitation-end-${index}`}>Effective until (optional)</label>
                <input id={`invitation-end-${index}`} type="datetime-local" value={draft.effectiveUntilLocal}
                  onChange={event => updateDraftRole(index, { effectiveUntilLocal: event.target.value })} disabled={busy}/></div>
            </div>
          </div>
        ))}
      </div>
      <div>
        <label htmlFor="tenant-invitation-reason">Reason *</label>
        <textarea id="tenant-invitation-reason" value={reason} onChange={event => setReason(event.target.value)}
          minLength={3} maxLength={500} rows={2} required disabled={busy}/>
      </div>
      <div className="membership-form-actions">
        <button type="submit" disabled={busy || !email.trim() || !reason.trim() || draftRoles.length === 0}>
          {busy ? "Creating invitation…" : "Create invitation"}
        </button>
      </div>
    </form>
    {createdSecret && <div className="invitation-secret-handoff" role="status">
      <strong>One-time development hand-off secret</strong>
      <p>This secret is shown only in the local Development environment. Copy it now; the API stores only its hash and will not return it again.</p>
      <label htmlFor="tenant-invitation-secret">Invitation secret</label>
      <textarea id="tenant-invitation-secret" value={createdSecret} readOnly rows={3} onFocus={event => event.currentTarget.select()}/>
      <small>Invitation ID: {createdInvitationId}</small>
    </div>}
    <div className="invitation-list">
      <div className="membership-panel-heading">
        <div><h4>Recent invitations</h4><p className="helper-text">{invitationTotalCount} invitation{invitationTotalCount === 1 ? "" : "s"} in your manageable scope</p></div>
      </div>
      {loading ? <p className="inline-status" role="status">Loading invitations…</p> :
        error && invitations.length === 0 ? null : invitations.length === 0 ? <p className="inline-status">No invitations have been created in your manageable scope.</p> :
        invitations.map(invitation => {
          const isPending = invitation.status === "Pending";
          const isExpired = invitation.status === "Expired";
          return <article className="invitation-card" key={invitation.id}>
            <div className="membership-card-main">
              <div><strong>{invitation.invitedEmail}</strong><small>Created {new Date(invitation.createdAtUtc).toLocaleString()}</small></div>
              <span className={`membership-status ${invitation.status === "Pending" ? "membership-status-active" : invitation.status === "Accepted" ? "membership-status-active" : "membership-status-inactive"}`}>{invitation.status}</span>
            </div>
            <p className="helper-text">Expires {new Date(invitation.expiresAtUtc).toLocaleString()}</p>
            <div className="invitation-assignment-summary">{invitation.roleAssignments.map((assignment,index) => (
              <div key={`${assignment.roleCode}-${index}`}>
                <strong>{assignment.roleCode}</strong>
                <span>{assignment.scopes.map(scope => formatScope(scope, hospitals, departmentsByHospital)).join(", ")}</span>
              </div>
            ))}</div>
            <small>{describeInvitationDeliveryStatus(invitation.deliveryStatus)}</small>
            {(isPending || isExpired) && <div className="invitation-lifecycle">
              <label htmlFor={`invitation-reason-${invitation.id}`}>Action reason</label>
              <input id={`invitation-reason-${invitation.id}`} value={lifecycleReasons[invitation.id] ?? ""}
                onChange={event => setLifecycleReasons(current => ({ ...current, [invitation.id]: event.target.value }))}
                maxLength={500} placeholder="Reason for resend or revoke" disabled={busy}/>
              <div className="membership-form-actions">
                <button type="button" className="clinical-secondary" onClick={() => runInvitationAction(invitation, "resend")}
                  disabled={busy || (lifecycleReasons[invitation.id]?.trim().length ?? 0) < 3}>Resend</button>
                {isPending && <button type="button" className="queue-action-danger" onClick={() => runInvitationAction(invitation, "revoke")}
                  disabled={busy || (lifecycleReasons[invitation.id]?.trim().length ?? 0) < 3}>Revoke</button>}
                {isExpired && <button type="button" className="clinical-secondary" onClick={() => runInvitationAction(invitation, "expire")} disabled={busy}>Mark expired</button>}
              </div>
            </div>}
          </article>;
        })}
      {invitationPage < invitationTotalPages && <div className="membership-form-actions" aria-live="polite">
        <small>Showing {invitations.length} of {invitationTotalCount} invitations</small>
        <button type="button" className="clinical-secondary" onClick={() => void loadMoreInvitations()}
          disabled={loading || loadingMoreInvitations || busy}>
          {loadingMoreInvitations ? "Loading…" : "Load more invitations"}
        </button>
      </div>}
    </div>
  </div>;
}

export function TenantMembershipManagement({
  isActive = true,
  baseUrl, accessToken, tenantId, currentIssuer, currentSubject, permissions, scopes, hospitals, roleRevision, onBusyChange
}: Props) {
  const canManage = permissions.includes("membership.manage");
  const tenantWide = scopes.some(scope => scope.scopeType === "Tenant");
  const hospitalScoped = scopes.some(scope => scope.scopeType === "Hospital");
  const allowedScopeTypes = useMemo<OrganizationScope["scopeType"][]>(() =>
    tenantWide ? ["Tenant", "Hospital", "Department"] : hospitalScoped ? ["Hospital", "Department"] : ["Department"],
  [tenantWide, hospitalScoped]);

  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
  const [membershipSnapshotKey, setMembershipSnapshotKey] = useState("");
  const [roleOptions, setRoleOptions] = useState<TenantRole[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [departmentsByHospital, setDepartmentsByHospital] = useState<Record<string, Department[]>>({});
  const [departmentLoads, setDepartmentLoads] = useState<string[]>([]);
  const [departmentErrorsByHospital, setDepartmentErrorsByHospital] = useState<Record<string, string>>({});
  const departmentCacheRef = useRef<Record<string, Department[]>>({});
  const departmentLoadsRef = useRef(new Set<string>());

  const [newSubject, setNewSubject] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newScopes, setNewScopes] = useState<OrganizationScope[]>([]);
  const [editingId, setEditingId] = useState("");
  const [editingRole, setEditingRole] = useState("");
  const [editingScopes, setEditingScopes] = useState<OrganizationScope[]>([]);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; subject: string; active: boolean } | null>(null);
  const [multipleAssignmentIds, setMultipleAssignmentIds] = useState<Set<string>>(new Set());
  const membershipQueryKey = JSON.stringify([tenantId, page]);
  const hasCurrentMembershipSnapshot = membershipSnapshotKey === membershipQueryKey;

  const departmentScopeKey = [...newScopes, ...editingScopes, ...memberships.flatMap(membership => membership.scopes)]
    .filter(scope => scope.scopeType === "Department" && scope.hospitalId)
    .map(scope => scope.hospitalId!)
    .filter((id, index, all) => all.indexOf(id) === index)
    .sort()
    .join("|");

  const loadDepartmentsForHospital = useCallback(async (hospitalId: string) => {
    if (!isActive || !hospitalId ||
        Object.prototype.hasOwnProperty.call(departmentCacheRef.current, hospitalId) ||
        departmentLoadsRef.current.has(hospitalId)) return;

    departmentLoadsRef.current.add(hospitalId);
    setDepartmentLoads(current => current.includes(hospitalId) ? current : [...current, hospitalId]);
    setDepartmentErrorsByHospital(current => {
      const next = { ...current };
      delete next[hospitalId];
      return next;
    });

    try {
      const result = await listDepartments(baseUrl, accessToken, tenantId, hospitalId);
      departmentCacheRef.current = { ...departmentCacheRef.current, [hospitalId]: result.items };
      setDepartmentsByHospital(current => ({ ...current, [hospitalId]: result.items }));
    } catch (cause) {
      setDepartmentErrorsByHospital(current => ({ ...current, [hospitalId]: getErrorMessage(cause) }));
    } finally {
      departmentLoadsRef.current.delete(hospitalId);
      setDepartmentLoads(current => current.filter(id => id !== hospitalId));
    }
  }, [isActive, baseUrl, accessToken, tenantId]);


  useEffect(() => {
    if (!newScopes.length) {
      const defaultType: OrganizationScope["scopeType"] = allowedScopeTypes.includes("Hospital") ? "Hospital" : "Department";
      const firstDepartmentScope = scopes.find(scope => scope.scopeType === "Department");
      setNewScopes([{
        scopeType: defaultType,
        hospitalId: hospitals[0]?.id ?? firstDepartmentScope?.hospitalId ?? null,
        departmentId: defaultType === "Department" ? firstDepartmentScope?.departmentId ?? null : null
      }]);
    }
  }, [allowedScopeTypes, hospitals, scopes, newScopes.length]);

  useEffect(() => {
    if (!isActive) return;
    departmentScopeKey.split("|").filter(Boolean).forEach(id => { void loadDepartmentsForHospital(id); });
  }, [isActive, departmentScopeKey]);

  async function refreshMemberships() {
    setLoading(true);
    setError("");
    try {
      const result = await listTenantMemberships(baseUrl, accessToken, tenantId, page);
      setMemberships(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
      setMembershipSnapshotKey(membershipQueryKey);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!isActive) return;
    let active = true;
    setLoading(true);
    Promise.all([
      listTenantMemberships(baseUrl, accessToken, tenantId, page),
      listTenantRoles(baseUrl, accessToken, tenantId)
    ])
      .then(([result, availableRoles]) => {
        if (!active) return;
        setMemberships(result.items);
        setTotalCount(result.totalCount);
        setTotalPages(result.totalPages);
        setMembershipSnapshotKey(membershipQueryKey);
        setRoleOptions(availableRoles);
        setNewRole(current => current && availableRoles.some(role => role.code === current && role.isActive)
          ? current
          : chooseLeastPrivilegeRole(availableRoles));
      })
      .catch(cause => { if (active) setError(getErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isActive, baseUrl, accessToken, tenantId, page, roleRevision]);

  async function runMutation(action: () => Promise<void>, message: string) {
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      await action();
      await refreshMemberships();
      setSuccess(message);
      setEditingId("");
      setConfirmTarget(null);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  function toScopeInputs(value: OrganizationScope[]): TenantMembershipScopeInput[] {
    return value.map(scope => ({
      scopeType: scope.scopeType,
      hospitalId: scope.scopeType === "Tenant" ? null : scope.hospitalId,
      departmentId: scope.scopeType === "Department" ? scope.departmentId : null
    }));
  }

  function validScopes(value: OrganizationScope[], roleCode = ""): boolean {
    return isValidRoleAssignmentScopes(roleCode, value);
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const scopeError = getRoleAssignmentScopeValidationError(newRole, newScopes);
    if (!currentIssuer || !newSubject.trim() || !newRole || scopeError) {
      setError(scopeError ?? "Enter the OIDC subject and complete at least one valid organization scope.");
      return;
    }
    await runMutation(async () => {
      await createTenantMembership(baseUrl, accessToken, tenantId, {
        issuer: currentIssuer,
        subject: newSubject.trim(),
        role: newRole,
        scopes: toScopeInputs(newScopes)
      });
      setNewSubject("");
      setNewRole(chooseLeastPrivilegeRole(roleOptions));
      setNewScopes([]);
    }, "Membership created.");
  }

  function beginEdit(membership: TenantMembership) {
    setEditingId(membership.id);
    setEditingRole(membership.role);
    setEditingScopes(membership.scopes.map(scope => ({ ...scope })));
    setError("");
    setSuccess("");
  }

  async function submitEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const membership = memberships.find(item => item.id === editingId);
    const scopeError = getRoleAssignmentScopeValidationError(editingRole, editingScopes);
    if (!membership || scopeError) {
      setError(scopeError ?? "Complete all organization scopes before saving this membership.");
      return;
    }
    await runMutation(async () => {
      await updateTenantMembership(baseUrl, accessToken, tenantId, membership.id, {
        role: editingRole,
        scopes: toScopeInputs(editingScopes)
      });
    }, "Membership access updated.");
  }

  async function confirmLifecycleChange() {
    if (!confirmTarget) return;
    const target = confirmTarget;
    await runMutation(async () => {
      if (target.active) await deactivateTenantMembership(baseUrl, accessToken, tenantId, target.id);
      else await reactivateTenantMembership(baseUrl, accessToken, tenantId, target.id);
    }, target.active ? "Membership deactivated." : "Membership reactivated.");
  }

  if (!canManage) return null;

  return <section className="section membership-section" id="memberships">
    <div className="section-heading"><div><label>TENANT ACCESS</label><h2>People &amp; access</h2><p className="helper-text">Invite new people to this tenant, review existing memberships and manage each person’s independently scoped role assignments. The API remains the authority for every permission and scope.</p></div></div>
    <section className="search-panel membership-onboarding-guide" aria-labelledby="membership-onboarding-title">
      <div className="membership-panel-heading">
        <div>
          <label>TEAM ONBOARDING</label>
          <h3 id="membership-onboarding-title">Add a person to your hospital team</h3>
          <p className="helper-text">Follow these steps without confusing a sign-in account, tenant access and a workforce record. The API validates every role and organization scope.</p>
        </div>
      </div>
      <ol>
        <li>
          <strong>Invite the person's sign-in identity</strong>
          <p>Enter the intended email address and request only the role assignments and hospital/department scopes the person needs. Email is not an identity key. This environment does not send email; the invitation will show its actual delivery state and any Development-only hand-off.</p>
          <a href="#tenant-invitation-email">Start an invitation</a>
        </li>
        <li>
          <strong>Confirm the tenant membership and access</strong>
          <p>After the invitation is accepted, find the person in Current memberships and review each active role assignment and its independent scope. Membership status and role-assignment status are separate. Use the advanced link only for an existing identity when its exact OIDC subject is known.</p>
          <a href="#tenant-memberships-list">Review current memberships</a>
        </li>
        <li>
          <strong>Create a workforce profile only when needed</strong>
          <p>The Staff and provider directory is a separate operational record. Creating a staff profile does not link it to an OIDC login or tenant membership. Add a hospital/department assignment only when the person works there; a provider designation does not establish credential verification, clinical privileges or prescribing authority.</p>
          <a href="/staff-management#staff-management">Open the Staff and provider directory</a>
        </li>
      </ol>
      <p className="helper-text">TenantAdmin manages organization structure and membership access within this tenant. It does not include patient, clinical, staff-credential, billing or financial access. TenantAdmin can delegate only the operational roles returned by the API; a HospitalAdmin assignment must target exactly one Hospital. Interface visibility is not authorization.</p>
    </section>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {success && <p className="registration-success" role="status">{success}</p>}

    <TenantInvitationManagement
      isActive={isActive}
      baseUrl={baseUrl}
      accessToken={accessToken}
      tenantId={tenantId}
      roleOptions={roleOptions}
      allowedScopeTypes={allowedScopeTypes}
      adminScopes={scopes}
      hospitals={hospitals}
      departmentsByHospital={departmentsByHospital}
      departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={loadDepartmentsForHospital}
      onBusyChange={onBusyChange}
    />
    <details className="membership-advanced-create">
      <summary>Manually link an existing identity</summary>
      <div className="membership-advanced-body">
        <div className="search-panel membership-create-panel">
          <div className="membership-panel-heading"><div><h3>Link an existing identity</h3><p className="helper-text">Use this only when the person already has an account in the configured identity provider. Enter the exact OIDC subject; email addresses are not identity keys. For new users, use the invitation workflow above.</p></div></div>
          <form onSubmit={submitCreate} className="membership-create-form">
            <div><label htmlFor="membership-issuer">Identity issuer</label><input id="membership-issuer" value={currentIssuer} readOnly disabled/></div>
            <div><label htmlFor="membership-subject">OIDC subject *</label><input id="membership-subject" value={newSubject} onChange={event=>setNewSubject(event.target.value)} maxLength={255} required disabled={busy}/></div>
            <div><label htmlFor="membership-role">Tenant role</label><select id="membership-role" value={newRole} onChange={event=>{
              const roleCode = event.target.value;
              setNewRole(roleCode);
              if (roleCode === "HospitalAdmin") {
                setNewScopes(defaultScopesForRole(roleCode, scopes, allowedScopeTypes, hospitals));
              }
            }} disabled={busy || roleOptions.filter(role => role.isActive).length === 0}><option value="">Choose an available role</option>{roleOptions.filter(role => role.isActive).map(role=><option key={role.code} value={role.code}>{role.name}</option>)}</select>{roleGuidanceText(newRole) && <p className="helper-text">{roleGuidanceText(newRole)}</p>}</div>
            <div className="membership-scope-section"><strong>Organization scope</strong><ScopeEditor value={newScopes} onChange={setNewScopes} allowedScopeTypes={scopeTypesForRole(newRole, allowedScopeTypes)} maxScopes={newRole === "HospitalAdmin" ? 1 : 25} hospitals={hospitals} departmentsByHospital={departmentsByHospital} departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={loadDepartmentsForHospital} disabled={busy} idPrefix="membership-create"/>{newRole === "HospitalAdmin" && <p className="helper-text">{HOSPITAL_ADMIN_SCOPE_ERROR}</p>}</div>
            <div className="membership-form-actions"><button type="submit" disabled={busy || !currentIssuer || !newSubject.trim() || !newRole || !validScopes(newScopes, newRole)}>{busy ? "Saving…" : "Create membership"}</button></div>
          </form>
        </div>
      </div>
    </details>

    <div className="membership-list-panel" id="tenant-memberships-list">
      <div className="membership-panel-heading"><div><h3>Current memberships</h3><p className="helper-text">{totalCount} membership{totalCount === 1 ? "" : "s"} in your manageable scope</p></div><button type="button" className="clinical-secondary" onClick={refreshMemberships} disabled={loading || busy}>Refresh</button></div>
      {loading && !hasCurrentMembershipSnapshot && <p className="inline-status" role="status">Loading memberships…</p>}
      {loading && hasCurrentMembershipSnapshot && <p className="inline-status" role="status">Refreshing memberships…</p>}
      {!loading && hasCurrentMembershipSnapshot && memberships.length === 0 && <p className="inline-status">No memberships are available in your administrative scope.</p>}
      {hasCurrentMembershipSnapshot && memberships.length > 0 &&
        <div className="membership-list">{memberships.map(membership => {
          const isSelf = membership.issuer === currentIssuer && membership.subject === currentSubject;
          return <article className="membership-card" key={membership.id}>
            <div className="membership-card-main">
              <div className="membership-identity-details"><span className="membership-identity-label">OIDC identity</span><strong className="membership-subject">{membership.subject}</strong>{isSelf && <span className="membership-self">Your account</span>}<small>Issuer: {membership.issuer}</small></div>
              <span className={membership.isActive ? "membership-status membership-status-active" : "membership-status membership-status-inactive"}>{membership.isActive ? "Active" : "Inactive"}</span>
            </div>
            <p className="membership-access-hint">Access is granted through the role assignments below. Each assignment keeps its own role, scope and effective dates.</p>
            <TenantRoleAssignmentManagement
              baseUrl={baseUrl}
              accessToken={accessToken}
              tenantId={tenantId}
              membership={membership}
              roleOptions={roleOptions}
              adminScopes={scopes}
              hospitals={hospitals}
              departmentsByHospital={departmentsByHospital}
              departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={loadDepartmentsForHospital}
              onBusyChange={onBusyChange}
              onMembershipChanged={refreshMemberships}
              onMultipleAssignmentsChange={(membershipId, multiple) => {
                setMultipleAssignmentIds(current => {
                  const next = new Set(current);
                  if (multiple) next.add(membershipId);
                  else next.delete(membershipId);
                  return next;
                });
              }}
            />
            {editingId === membership.id ? <form className="membership-edit-form" onSubmit={submitEdit}>
              <div><label htmlFor={`membership-role-${membership.id}`}>Role</label><select id={`membership-role-${membership.id}`} value={editingRole} onChange={event=>setEditingRole(event.target.value)} disabled={busy}>
                {!roleOptions.some(role => role.code === editingRole && role.isActive) && <option value={editingRole} disabled>{editingRole} · current assignment (not delegable)</option>}
                {roleOptions.filter(role => role.isActive).map(role=><option key={role.code} value={role.code}>{role.name}</option>)}
              </select></div>
              <div className="membership-scope-section"><strong>Organization scopes</strong><ScopeEditor value={editingScopes} onChange={setEditingScopes} allowedScopeTypes={scopeTypesForRole(editingRole, allowedScopeTypes, membership.scopes)} maxScopes={editingRole === "HospitalAdmin" ? 1 : 25} hospitals={hospitals} departmentsByHospital={departmentsByHospital} departmentLoads={departmentLoads} departmentErrorsByHospital={departmentErrorsByHospital} onLoadDepartments={loadDepartmentsForHospital} disabled={busy} idPrefix={`membership-edit-${membership.id}`}/>{editingRole === "HospitalAdmin" && <p className="helper-text">{HOSPITAL_ADMIN_SCOPE_ERROR}</p>}</div>
              <div className="membership-form-actions"><button type="submit" disabled={busy || isSelf || !validScopes(editingScopes, editingRole)}>Save access</button><button type="button" className="clinical-secondary" onClick={()=>setEditingId("")} disabled={busy}>Cancel</button></div>
            </form> : <div className="membership-actions">
              <button type="button" className="clinical-secondary" onClick={()=>beginEdit(membership)}
                disabled={busy || isSelf || multipleAssignmentIds.has(membership.id)}
                title={multipleAssignmentIds.has(membership.id) ? "Use Manage role assignments to edit the person’s independent roles and scopes." : undefined}>Edit membership access</button>
              {membership.isActive
                ? <button type="button" className="queue-action-danger" onClick={()=>setConfirmTarget({id:membership.id,subject:membership.subject,active:true})} disabled={busy || isSelf}>Deactivate</button>
                : <button type="button" className="clinical-secondary" onClick={()=>setConfirmTarget({id:membership.id,subject:membership.subject,active:false})} disabled={busy || isSelf}>Reactivate</button>}
            </div>}
            {confirmTarget?.id === membership.id && <div className="membership-confirm" role="group" aria-labelledby={`membership-confirm-${membership.id}`}>
              <p id={`membership-confirm-${membership.id}`}>{confirmTarget.active ? "Deactivate" : "Reactivate"} membership for <strong>{confirmTarget.subject}</strong>?</p>
              <div className="membership-form-actions"><button type="button" className={confirmTarget.active ? "queue-action-danger" : ""} onClick={confirmLifecycleChange} disabled={busy}>{confirmTarget.active ? "Confirm deactivation" : "Confirm reactivation"}</button><button type="button" className="clinical-secondary" onClick={()=>setConfirmTarget(null)} disabled={busy}>Cancel</button></div>
            </div>}
          </article>;
        })}</div>}
      {totalPages > 1 && <div className="pagination"><button type="button" onClick={()=>setPage(current=>Math.max(1,current-1))} disabled={loading||page<=1}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" onClick={()=>setPage(current=>Math.min(totalPages,current+1))} disabled={loading||page>=totalPages}>Next</button></div>}
    </div>
  </section>;
}
