
export interface OverviewVisibilityCapabilities {
  canReadAppointments: boolean;
  canReadQueue: boolean;
  canReadDailyCollection: boolean;
  canReadFacilities: boolean;
  canReadIdentifierPolicy: boolean;
  canReadStaff: boolean;
  canReadBilling: boolean;
  canManageMemberships: boolean;
  canReadInpatientRequests: boolean;
  canReadClinical: boolean;
}

/**
 * Controls only whether the read-oriented My work route is reachable.
 * Data and actions inside the route continue to use their own permissions.
 */
export function canViewHospitalOverview(capabilities: OverviewVisibilityCapabilities): boolean {
  return Object.values(capabilities).some(Boolean);
}

export interface ScopedPermissionAssignment {
  status: string;
  effectiveFromUtc: string;
  effectiveUntilUtc: string | null;
  scopes: Array<{
    scopeType: "Tenant" | "Hospital" | "Department";
    hospitalId: string | null;
    departmentId: string | null;
  }>;
  permissions: string[];
}

/**
 * Combines legacy membership grants with active role-assignment grants for
 * workspace visibility. Assignment permissions are included only when that
 * same assignment's scope covers the selected hospital/department.
 *
 * This is a presentation helper only. Every API operation still performs its
 * own server-side permission-and-resource-scope authorization.
 */
/**
 * Returns true only when one active, effective assignment contains both the
 * requested permission and a Tenant scope. Separate role assignments cannot
 * be combined to satisfy this tenant-registry capability.
 */
export function hasTenantScopedPermission(
  roleAssignments: ScopedPermissionAssignment[] | undefined,
  permissionCode: string,
  nowMilliseconds = Date.now()
): boolean {
  if (!permissionCode) return false;

  return (roleAssignments ?? []).some(assignment => {
    if (assignment.status !== "Active" || !assignment.permissions.includes(permissionCode)) return false;
    const startsAt = Date.parse(assignment.effectiveFromUtc);
    if (!Number.isFinite(startsAt) || startsAt > nowMilliseconds) return false;
    if (assignment.effectiveUntilUtc) {
      const endsAt = Date.parse(assignment.effectiveUntilUtc);
      if (!Number.isFinite(endsAt) || endsAt <= nowMilliseconds) return false;
    }
    return assignment.scopes.some(scope => scope.scopeType === "Tenant");
  });
}

/**
 * Applies the same tenant-scope rule to the persisted legacy membership role.
 * System roles expose their baseline permissions separately from assignment
 * snapshots, so the permission and Tenant scope must still come from that one
 * membership context rather than from unrelated assignments.
 */
export function hasLegacyTenantScopedPermission(
  permissions: readonly string[] | undefined,
  scopes: readonly { scopeType: "Tenant" | "Hospital" | "Department" }[] | undefined,
  permissionCode: string
): boolean {
  return !!permissionCode &&
    (permissions ?? []).includes(permissionCode) &&
    (scopes ?? []).some(scope => scope.scopeType === "Tenant");
}

export function resolveTenantContextPermissions(
  legacyPermissions: string[],
  roleAssignments: ScopedPermissionAssignment[] | undefined,
  hospitalId: string,
  departmentId: string,
  nowMilliseconds = Date.now()
): string[] {
  const effective = new Set(legacyPermissions);

  for (const assignment of roleAssignments ?? []) {
    if (assignment.status !== "Active") continue;

    const startsAt = Date.parse(assignment.effectiveFromUtc);
    if (!Number.isFinite(startsAt) || startsAt > nowMilliseconds) continue;

    if (assignment.effectiveUntilUtc) {
      const endsAt = Date.parse(assignment.effectiveUntilUtc);
      if (!Number.isFinite(endsAt) || endsAt <= nowMilliseconds) continue;
    }

    const scopeApplies = assignment.scopes.some(scope => {
      if (scope.scopeType === "Tenant") return true;
      if (!hospitalId || scope.hospitalId !== hospitalId) return false;
      if (scope.scopeType === "Hospital") return true;
      return scope.scopeType === "Department" &&
        !!departmentId &&
        scope.departmentId === departmentId;
    });

    if (!scopeApplies) continue;
    for (const permission of assignment.permissions) {
      if (permission) effective.add(permission);
    }
  }

  return [...effective].sort((left, right) => left.localeCompare(right));
}

export const WORKSPACE_TENANT_SELECTION_KEY = "heapcare.workspace.tenantId";
const WORKSPACE_HOSPITAL_SELECTION_PREFIX = "heapcare.workspace.hospitalId.";
const WORKSPACE_DEPARTMENT_SELECTION_PREFIX = "heapcare.workspace.departmentId.";
const LEGACY_TENANT_SELECTION_KEY = "compile" + "care.workspace.tenantId";
const LEGACY_HOSPITAL_SELECTION_PREFIX = "compile" + "care.workspace.hospitalId.";

export function workspaceHospitalSelectionKey(tenantId: string): string {
  return `${WORKSPACE_HOSPITAL_SELECTION_PREFIX}${tenantId}`;
}

export function workspaceDepartmentSelectionKey(
  tenantId: string,
  hospitalId: string,
  issuer: string,
  subject: string
): string {
  return `${WORKSPACE_DEPARTMENT_SELECTION_PREFIX}${encodeURIComponent(JSON.stringify([tenantId, hospitalId, issuer, subject]))}`;
}

function legacySelectionKey(key: string): string | null {
  if (key === WORKSPACE_TENANT_SELECTION_KEY) return LEGACY_TENANT_SELECTION_KEY;
  if (key.startsWith(WORKSPACE_HOSPITAL_SELECTION_PREFIX)) {
    return `${LEGACY_HOSPITAL_SELECTION_PREFIX}${key.slice(WORKSPACE_HOSPITAL_SELECTION_PREFIX.length)}`;
  }
  return null;
}

export function readWorkspaceSelection(key: string): string {
  try {
    const current = window.sessionStorage.getItem(key);
    if (current !== null) return current;

    const legacyKey = legacySelectionKey(key);
    if (!legacyKey) return "";
    const legacyValue = window.sessionStorage.getItem(legacyKey);
    if (legacyValue === null) return "";

    window.sessionStorage.setItem(key, legacyValue);
    window.sessionStorage.removeItem(legacyKey);
    return legacyValue;
  } catch {
    return "";
  }
}

export function writeWorkspaceSelection(key: string, value: string): void {
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Storage can be unavailable in restricted browser contexts; selection remains in memory.
  }
}

export function resolveTenantSelection<T extends { tenantId: string }>(
  contexts: T[],
  currentTenantId: string,
  storedTenantId: string
): string {
  if (currentTenantId && contexts.some(context => context.tenantId === currentTenantId)) return currentTenantId;
  if (storedTenantId && contexts.some(context => context.tenantId === storedTenantId)) return storedTenantId;
  return contexts.length === 1 ? contexts[0].tenantId : "";
}

export function resolveHospitalSelection<T extends { id: string }>(
  hospitals: T[],
  storedHospitalId: string
): string {
  if (storedHospitalId && hospitals.some(hospital => hospital.id === storedHospitalId)) return storedHospitalId;
  return hospitals.length === 1 ? hospitals[0].id : "";
}

/** Appends a directory page without duplicating an item that was pinned to restore a saved selection. */
export function mergeDirectoryItems<T extends { id: string }>(
  current: readonly T[],
  incoming: readonly T[]
): T[] {
  const merged = new Map(current.map(item => [item.id, item]));
  for (const item of incoming) merged.set(item.id, item);
  return [...merged.values()];
}

/** Merges authenticated tenant-context pages by stable tenant identity. */
export function mergeTenantContextPages<T extends { tenantId: string }>(
  current: readonly T[],
  incoming: readonly T[]
): T[] {
  const merged = new Map(current.map(item => [item.tenantId, item]));
  for (const item of incoming) merged.set(item.tenantId, item);
  return [...merged.values()];
}

export function resolveDepartmentSelection<T extends { id: string }>(
  departments: T[],
  currentDepartmentId: string,
  storedDepartmentId: string
): string {
  if (currentDepartmentId && departments.some(department => department.id === currentDepartmentId))
    return currentDepartmentId;
  if (storedDepartmentId && departments.some(department => department.id === storedDepartmentId))
    return storedDepartmentId;
  return departments.length === 1 ? departments[0].id : "";
}

/**
 * Selects a task-oriented initial workspace using the tenant membership role
 * together with the effective permission set for the selected organization
 * context. The base membership role alone is not sufficient when a user has
 * additional scoped role assignments.
 *
 * This is a navigation preference only; route visibility and every API
 * operation remain governed by effective permissions and server-side scope.
 */
export function resolveDefaultWorkspaceSection(
  primaryRoleCode: string,
  allowedSections: readonly string[],
  effectivePermissions: readonly string[] = [],
  fallbackOrder: readonly string[] = allowedSections
): string {
  if (allowedSections.length === 0) return "";

  const has = (permission: string) => effectivePermissions.includes(permission);
  const hasAny = (...permissions: string[]) => permissions.some(has);
  const canOpen = (section: string) => allowedSections.includes(section);

  // Platform operators start at the separate control plane even when they also
  // hold tenant-scoped permissions. This changes navigation only, never access.
  if (primaryRoleCode === "PlatformOperator" && canOpen("platform-tenants")) {
    return "platform-tenants";
  }

  // Retain the explicit defaults for the built-in roles. A base role can have
  // several workspaces, but the first destination should still match its daily job.
  if (primaryRoleCode === "PatientRegistrar" && canOpen("reception")) {
    return "reception";
  }

  if (primaryRoleCode === "ClinicalUser" && has("encounter.read") && canOpen("clinical")) {
    return "clinical";
  }

  if (primaryRoleCode === "HospitalAdmin") {
    if (has("membership.manage") || has("staff.manage")) {
      if (canOpen("overview")) return "overview";
    }

    if (has("encounter.read") && canOpen("clinical")) return "clinical";

    if (
      (has("patient.register") || has("appointment.manage") || has("queue.manage")) &&
      canOpen("reception")
    ) {
      return "reception";
    }

    if (canOpen("overview")) return "overview";
  }

  // Tenant administrators manage organization membership and access. The My work
  // hub is their starting point; it keeps team access visible before facility
  // registry tasks without expanding the active assignment's permissions.
  if (primaryRoleCode === "TenantAdmin" && has("membership.manage") && canOpen("overview")) {
    return "overview";
  }

  if (primaryRoleCode === "FacilityManager" && has("facility.write") && canOpen("facilities")) {
    return "facilities";
  }

  if (primaryRoleCode === "FacilityViewer" && canOpen("overview")) {
    return "overview";
  }

  // Custom and multi-role memberships use the effective permissions for the
  // selected hospital/department. Prefer a concrete daily task over the static
  // module order in App.tsx. This only chooses a starting page; it never adds an
  // allowed section or replaces server-side authorization.
  if (has("encounter.read") && canOpen("clinical")) {
    return "clinical";
  }

  if (
    hasAny("inpatient.read", "inpatient.admission.approve", "inpatient.admission.request") &&
    canOpen("admissions")
  ) {
    return "admissions";
  }

  if (has("patient.read") && canOpen("reception")) {
    return "reception";
  }

  if (has("patient.register") && canOpen("patient-registration")) {
    return "patient-registration";
  }

  if (
    hasAny("appointment.read", "appointment.manage", "availability.manage") &&
    canOpen("appointment-management")
  ) {
    return "appointment-management";
  }

  if (hasAny("queue.read", "queue.manage") && canOpen("queue")) {
    return "queue";
  }

  if (
    hasAny("billing.invoice.read", "billing.invoice.manage", "billing.report.read") &&
    canOpen("billing")
  ) {
    return "billing";
  }

  if (hasAny("staff.read", "staff.manage") && canOpen("staff-management")) {
    return "staff-management";
  }

  if (has("facility.write") && canOpen("facilities")) {
    return "facilities";
  }

  if (
    (has("membership.manage") || has("facility.read")) &&
    canOpen("overview")
  ) {
    return "overview";
  }

  return fallbackOrder.find(section => canOpen(section)) ??
    allowedSections[0] ??
    "";
}
