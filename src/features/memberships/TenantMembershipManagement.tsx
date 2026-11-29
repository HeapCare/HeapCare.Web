import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { OrganizationScope, Hospital, Department, TenantMembership, TenantMembershipScopeInput, TenantRole, TenantRoleAssignment } from "../../api/heapcare";
import {
  ApiError,
  createTenantMembership,
  createTenantRoleAssignment,
  expireTenantRoleAssignment,
  listTenantRoleAssignments,
  revokeTenantRoleAssignment,
  updateTenantRoleAssignmentScopes,
  deactivateTenantMembership,
  listDepartments,
  listTenantMemberships,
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
  onLoadDepartments: (hospitalId: string) => void;
  disabled: boolean;
  idPrefix: string;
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

function ScopeEditor({
  value, onChange, allowedScopeTypes, hospitals, departmentsByHospital, onLoadDepartments, disabled, idPrefix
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
    if (value.length >= 25 || value.some(scope => scope.scopeType === "Tenant")) return;
    const type = allowedScopeTypes.includes("Hospital") ? "Hospital" : "Department";
    onChange([...value, createScope(type, hospitals[0]?.id ?? null)]);
  }

  return <div className="membership-scope-editor">
    {value.map((scope, index) => {
      const hospitalId = scope.hospitalId ?? "";
      const departments = hospitalId ? departmentsByHospital[hospitalId] ?? [] : [];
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
            disabled={disabled || !hospitalId || !departmentsByHospital[hospitalId]}
            onChange={event => changeScope(index, { departmentId: event.target.value || null })}>
            <option value="">Choose department</option>
            {departments.map(department => <option key={department.id} value={department.id}>{department.name}{department.code ? ` · ${department.code}` : ""}</option>)}
          </select>
        </div>}
        {value.length > 1 && <button type="button" className="queue-action-danger membership-remove-scope"
          onClick={() => onChange(value.filter((_, position) => position !== index))} disabled={disabled}>Remove scope</button>}
      </div>;
    })}
    {!value.some(scope => scope.scopeType === "Tenant") && value.length < 25 &&
      <button type="button" className="clinical-secondary membership-add-scope" onClick={addScope} disabled={disabled || hospitals.length === 0}>Add another scope</button>}
    {value.some(scope => scope.scopeType === "Tenant") && <p className="helper-text">Tenant-wide access is exclusive and cannot be combined with hospital or department scopes.</p>}
  </div>;
}

interface Props {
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

function isValidAssignmentScopes(value: OrganizationScope[]): boolean {
  if (value.length === 0 || value.length > 25) return false;
  if (value.some(scope => scope.scopeType === "Tenant")) return value.length === 1;
  return value.every(scope => scope.scopeType === "Hospital"
    ? !!scope.hospitalId
    : !!scope.hospitalId && !!scope.departmentId);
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
  onLoadDepartments: (hospitalId: string) => void;
  onBusyChange: (busy: boolean) => void;
  onMembershipChanged: () => Promise<void>;
  onMultipleAssignmentsChange: (membershipId: string, multiple: boolean) => void;
}

function TenantRoleAssignmentManagement({
  baseUrl, accessToken, tenantId, membership, roleOptions, adminScopes, hospitals,
  departmentsByHospital, onLoadDepartments, onBusyChange, onMembershipChanged,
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

  const allowedScopeTypes = useMemo<OrganizationScope["scopeType"][]>(() => {
    const tenantWide = adminScopes.some(scope => scope.scopeType === "Tenant");
    const hospitalScoped = adminScopes.some(scope => scope.scopeType === "Hospital");
    return tenantWide ? ["Tenant", "Hospital", "Department"]
      : hospitalScoped ? ["Hospital", "Department"] : ["Department"];
  }, [adminScopes]);

  async function loadAssignments() {
    setLoadingAssignments(true);
    setError("");
    try {
      const result = await listTenantRoleAssignments(baseUrl, accessToken, tenantId, membership.id);
      setAssignments(result);
      onMultipleAssignmentsChange(
        membership.id,
        result.filter(item => item.status === "Active").length > 1
      );
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoadingAssignments(false);
    }
  }

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoadingAssignments(true);
    listTenantRoleAssignments(baseUrl, accessToken, tenantId, membership.id)
      .then(result => {
        if (!active) return;
        setAssignments(result);
        onMultipleAssignmentsChange(
          membership.id,
          result.filter(item => item.status === "Active").length > 1
        );
      })
      .catch(cause => { if (active) setError(getErrorMessage(cause)); })
      .finally(() => { if (active) setLoadingAssignments(false); });
    return () => { active = false; };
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
    if (!newRoleCode || !isValidAssignmentScopes(newScopes) || newReason.trim().length < 3) {
      setError("Choose a role, complete at least one valid scope, and enter a reason of at least 3 characters.");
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
    if (!isValidAssignmentScopes(editingScopes) || editingReason.trim().length < 3) {
      setError("Complete at least one valid scope and enter a reason of at least 3 characters.");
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
              {editingAssignmentId === assignment.id ? <form className="membership-edit-form" onSubmit={event => submitScopeEdit(event, assignment)}>
                <div className="membership-scope-section">
                  <strong>New assignment scopes</strong>
                  <ScopeEditor value={editingScopes} onChange={setEditingScopes} allowedScopeTypes={allowedScopeTypes}
                    hospitals={hospitals} departmentsByHospital={departmentsByHospital}
                    onLoadDepartments={onLoadDepartments} disabled={saving} idPrefix={`assignment-edit-${assignment.id}`}/>
                </div>
                <div>
                  <label htmlFor={`assignment-edit-reason-${assignment.id}`}>Reason for scope change *</label>
                  <textarea id={`assignment-edit-reason-${assignment.id}`} value={editingReason}
                    onChange={event => setEditingReason(event.target.value)} minLength={3} maxLength={500} rows={2} required disabled={saving}/>
                </div>
                <div className="membership-form-actions">
                  <button type="submit" disabled={saving || !isValidAssignmentScopes(editingScopes) || editingReason.trim().length < 3}>Save scope changes</button>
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
          <select id={`assignment-role-${membership.id}`} value={newRoleCode} onChange={event => setNewRoleCode(event.target.value)} disabled={saving || availableRoles.length === 0}>
            <option value="">Choose a role</option>
            {availableRoles.map(role => <option key={role.code} value={role.code}>{role.name} · {role.code}</option>)}
          </select>
          {availableRoles.length === 0 && <small className="helper-text">No additional active roles are available to assign.</small>}
        </div>
        <div className="membership-scope-section">
          <strong>Role scope</strong>
          <ScopeEditor value={newScopes} onChange={setNewScopes} allowedScopeTypes={allowedScopeTypes}
            hospitals={hospitals} departmentsByHospital={departmentsByHospital}
            onLoadDepartments={onLoadDepartments} disabled={saving} idPrefix={`assignment-create-${membership.id}`}/>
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
          <button type="submit" disabled={saving || !newRoleCode || !isValidAssignmentScopes(newScopes) || newReason.trim().length < 3}>Add role assignment</button>
          <button type="button" className="clinical-secondary" onClick={loadAssignments} disabled={loadingAssignments || saving}>Refresh assignments</button>
        </div>
      </form>}
      <p className="helper-text">Membership status remains separate from role-assignment status. Deactivating a membership blocks all assignments; revoking one role does not deactivate the user's other roles.</p>
      {activeCount > 1 && <p className="inline-status">This membership has multiple active assignments. Use the controls above; the legacy single-role editor is locked to prevent changing the wrong scope.</p>}
    </>}
  </div>;
}

export function TenantMembershipManagement({
  baseUrl, accessToken, tenantId, currentIssuer, currentSubject, permissions, scopes, hospitals, roleRevision, onBusyChange
}: Props) {
  const canManage = permissions.includes("membership.manage");
  const tenantWide = scopes.some(scope => scope.scopeType === "Tenant");
  const hospitalScoped = scopes.some(scope => scope.scopeType === "Hospital");
  const allowedScopeTypes = useMemo<OrganizationScope["scopeType"][]>(() =>
    tenantWide ? ["Tenant", "Hospital", "Department"] : hospitalScoped ? ["Hospital", "Department"] : ["Department"],
  [tenantWide, hospitalScoped]);

  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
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

  const [newSubject, setNewSubject] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newScopes, setNewScopes] = useState<OrganizationScope[]>([]);
  const [editingId, setEditingId] = useState("");
  const [editingRole, setEditingRole] = useState("");
  const [editingScopes, setEditingScopes] = useState<OrganizationScope[]>([]);
  const [confirmTarget, setConfirmTarget] = useState<{ id: string; subject: string; active: boolean } | null>(null);
  const [multipleAssignmentIds, setMultipleAssignmentIds] = useState<Set<string>>(new Set());

  const departmentScopeKey = [...newScopes, ...editingScopes, ...memberships.flatMap(membership => membership.scopes)]
    .filter(scope => scope.scopeType === "Department" && scope.hospitalId)
    .map(scope => scope.hospitalId!)
    .filter((id, index, all) => all.indexOf(id) === index)
    .sort()
    .join("|");

  async function loadDepartmentsForHospital(hospitalId: string) {
    if (!hospitalId || departmentsByHospital[hospitalId] || departmentLoads.includes(hospitalId)) return;
    setDepartmentLoads(current => [...current, hospitalId]);
    try {
      const result = await listDepartments(baseUrl, accessToken, tenantId, hospitalId);
      setDepartmentsByHospital(current => ({ ...current, [hospitalId]: result.items }));
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setDepartmentLoads(current => current.filter(id => id !== hospitalId));
    }
  }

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
    departmentScopeKey.split("|").filter(Boolean).forEach(id => { void loadDepartmentsForHospital(id); });
  }, [departmentScopeKey]);

  async function refreshMemberships() {
    setLoading(true);
    setError("");
    try {
      const result = await listTenantMemberships(baseUrl, accessToken, tenantId, page);
      setMemberships(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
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
        setRoleOptions(availableRoles);
        setNewRole(current => current && availableRoles.some(role => role.code === current && role.isActive)
          ? current
          : chooseLeastPrivilegeRole(availableRoles));
      })
      .catch(cause => { if (active) setError(getErrorMessage(cause)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, page, roleRevision]);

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

  function validScopes(value: OrganizationScope[]): boolean {
    if (value.length === 0 || value.length > 25) return false;
    if (value.some(scope => scope.scopeType === "Tenant")) return value.length === 1;
    return value.every(scope => scope.scopeType === "Hospital"
      ? !!scope.hospitalId
      : !!scope.hospitalId && !!scope.departmentId);
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!currentIssuer || !newSubject.trim() || !newRole || !validScopes(newScopes)) {
      setError("Enter the OIDC subject and complete at least one valid organization scope.");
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
    if (!membership || !validScopes(editingScopes)) {
      setError("Complete all organization scopes before saving this membership.");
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
    <div className="section-heading"><div><label>TENANT ACCESS</label><h2>Membership administration</h2><p className="helper-text">Manage tenant roles and organization scopes. Changes are audited by the API and never grant access outside your own administrative scope.</p></div></div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {success && <p className="registration-success" role="status">{success}</p>}

    <div className="search-panel membership-create-panel">
      <div className="membership-panel-heading"><div><h3>Add a membership</h3><p className="helper-text">The person must already exist in the configured identity provider. Use their exact OIDC subject, not their email address. HeapCare creates the tenant membership; it does not create identity-provider users.</p></div></div>
      <form onSubmit={submitCreate} className="membership-create-form">
        <div><label htmlFor="membership-issuer">Identity issuer</label><input id="membership-issuer" value={currentIssuer} readOnly disabled/></div>
        <div><label htmlFor="membership-subject">OIDC subject *</label><input id="membership-subject" value={newSubject} onChange={event=>setNewSubject(event.target.value)} maxLength={255} required disabled={busy}/></div>
        <div><label htmlFor="membership-role">Tenant role</label><select id="membership-role" value={newRole} onChange={event=>setNewRole(event.target.value)} disabled={busy || roleOptions.filter(role => role.isActive).length === 0}><option value="">Choose an available role</option>{roleOptions.filter(role => role.isActive).map(role=><option key={role.code} value={role.code}>{role.name}</option>)}</select></div>
        <div className="membership-scope-section"><strong>Organization scope</strong><ScopeEditor value={newScopes} onChange={setNewScopes} allowedScopeTypes={allowedScopeTypes} hospitals={hospitals} departmentsByHospital={departmentsByHospital} onLoadDepartments={loadDepartmentsForHospital} disabled={busy} idPrefix="membership-create"/></div>
        <div className="membership-form-actions"><button type="submit" disabled={busy || !currentIssuer || !newSubject.trim() || !newRole || !validScopes(newScopes)}>{busy ? "Saving…" : "Create membership"}</button></div>
      </form>
    </div>

    <div className="membership-list-panel">
      <div className="membership-panel-heading"><div><h3>Current memberships</h3><p className="helper-text">{totalCount} membership{totalCount === 1 ? "" : "s"} in your manageable scope</p></div><button type="button" className="clinical-secondary" onClick={refreshMemberships} disabled={loading || busy}>Refresh</button></div>
      {loading ? <p className="inline-status" role="status">Loading memberships…</p> : memberships.length === 0 ? <p className="inline-status">No memberships are available in your administrative scope.</p> :
        <div className="membership-list">{memberships.map(membership => {
          const isSelf = membership.issuer === currentIssuer && membership.subject === currentSubject;
          return <article className="membership-card" key={membership.id}>
            <div className="membership-card-main">
              <div><strong>{membership.subject}</strong>{isSelf && <span className="membership-self">Your account</span>}<small>{membership.issuer}</small></div>
              <span className={membership.isActive ? "membership-status membership-status-active" : "membership-status membership-status-inactive"}>{membership.isActive ? "Active" : "Inactive"}</span>
            </div>
            <div className="membership-card-meta"><span>Legacy role: <strong>{membership.role}</strong></span><span>{membership.scopes.map(scope => formatScope(scope, hospitals, departmentsByHospital)).join(" · ")}</span></div>
            <TenantRoleAssignmentManagement
              baseUrl={baseUrl}
              accessToken={accessToken}
              tenantId={tenantId}
              membership={membership}
              roleOptions={roleOptions}
              adminScopes={scopes}
              hospitals={hospitals}
              departmentsByHospital={departmentsByHospital}
              onLoadDepartments={loadDepartmentsForHospital}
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
              <div className="membership-scope-section"><strong>Organization scopes</strong><ScopeEditor value={editingScopes} onChange={setEditingScopes} allowedScopeTypes={allowedScopeTypes} hospitals={hospitals} departmentsByHospital={departmentsByHospital} onLoadDepartments={loadDepartmentsForHospital} disabled={busy} idPrefix={`membership-edit-${membership.id}`}/></div>
              <div className="membership-form-actions"><button type="submit" disabled={busy || isSelf || !validScopes(editingScopes)}>Save access</button><button type="button" className="clinical-secondary" onClick={()=>setEditingId("")} disabled={busy}>Cancel</button></div>
            </form> : <div className="membership-actions">
              <button type="button" className="clinical-secondary" onClick={()=>beginEdit(membership)}
                disabled={busy || isSelf || multipleAssignmentIds.has(membership.id)}
                title={multipleAssignmentIds.has(membership.id) ? "Use Manage role assignments to edit independent roles and scopes." : undefined}>Edit legacy access</button>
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
