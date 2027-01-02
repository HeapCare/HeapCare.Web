export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AuditEvent {
  id: string;
  tenantId: string | null;
  requestedTenantId: string | null;
  actorIssuer: string | null;
  actorSubject: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  httpMethod: string;
  routeTemplate: string;
  outcome: string;
  statusCode: number;
  correlationId: string;
  occurredAtUtc: string;
}

export interface AuditEventQuery {
  fromUtc: string;
  toUtc: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  page?: number;
  pageSize?: number;
}


export interface OrganizationScope {
  scopeType: "Tenant" | "Hospital" | "Department";
  hospitalId: string | null;
  departmentId: string | null;
}

export interface UserTenantRoleAssignment {
  assignmentId: string;
  roleId: string;
  roleCode: string;
  status: "Pending" | "Active" | "Revoked" | "Expired";
  effectiveFromUtc: string;
  effectiveUntilUtc: string | null;
  scopes: OrganizationScope[];
  permissions: string[];
}

export interface UserTenantContext {
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  role: string;
  scopes: OrganizationScope[];
  permissions: string[];
  roleAssignments?: UserTenantRoleAssignment[];
}

export interface CurrentStaffAssignment {
  hospitalId: string;
  departmentId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface CurrentStaffContext {
  staffProfileId: string;
  assignments: CurrentStaffAssignment[];
}

export interface TenantMembership {
  id: string;
  issuer: string;
  subject: string;
  role: string;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  scopes: OrganizationScope[];
  userIdentityId: string;
}

export type TenantRoleAssignmentStatus = "Pending" | "Active" | "Revoked" | "Expired";

export interface TenantRoleAssignment {
  id: string;
  roleId: string;
  roleCode: string;
  status: TenantRoleAssignmentStatus;
  effectiveFromUtc: string;
  effectiveUntilUtc: string | null;
  scopes: OrganizationScope[];
  reason: string | null;
}

export interface TenantRoleAssignmentAuditSnapshot {
  roleCode: string;
  status: string;
  effectiveFromUtc: string;
  effectiveUntilUtc: string | null;
  scopes: OrganizationScope[];
}

export interface TenantRoleAssignmentAudit {
  id: string;
  action: string;
  actorIssuer: string | null;
  actorSubject: string | null;
  reason: string;
  previousState: TenantRoleAssignmentAuditSnapshot | null;
  newState: TenantRoleAssignmentAuditSnapshot;
  changedAtUtc: string;
}

export interface TenantRoleAssignmentCreateInput {
  roleCode: string;
  scopes: TenantMembershipScopeInput[];
  effectiveFromUtc: string | null;
  effectiveUntilUtc: string | null;
  reason: string;
}

export interface TenantRoleAssignmentScopeUpdateInput {
  scopes: TenantMembershipScopeInput[];
  reason: string;
}

export type TenantInvitationStatus = "Pending" | "Accepted" | "Expired" | "Revoked";

export interface TenantInvitationRoleAssignment {
  roleCode: string;
  effectiveFromUtc: string;
  effectiveUntilUtc: string | null;
  scopes: OrganizationScope[];
}

export interface TenantInvitation {
  id: string;
  invitedEmail: string;
  status: TenantInvitationStatus;
  expiresAtUtc: string;
  createdAtUtc: string;
  acceptedAtUtc: string | null;
  revokedAtUtc: string | null;
  reason: string;
  roleAssignments: TenantInvitationRoleAssignment[];
  localSecret: string | null;
  deliveryStatus: "NotConfigured" | "DevelopmentHandOff" | string;
}

export interface TenantInvitationRequestedRoleInput {
  roleCode: string;
  scopes: TenantMembershipScopeInput[];
  effectiveFromUtc: string | null;
  effectiveUntilUtc: string | null;
}

export interface TenantInvitationCreateInput {
  invitedEmail: string;
  roleAssignments: TenantInvitationRequestedRoleInput[];
  expiresAtUtc: string | null;
  reason: string;
  idempotencyKey: string;
}

export interface TenantInvitationAcceptance {
  invitationId: string;
  tenantId: string;
  membershipId: string;
  membershipCreated: boolean;
  assignedRoles: string[];
  acceptedAtUtc: string;
}

export interface TenantMembershipScopeInput {
  scopeType: OrganizationScope["scopeType"];
  hospitalId: string | null;
  departmentId: string | null;
}

export type TenantPermissionRisk = "Standard" | "Sensitive" | "Critical" | number;

export interface TenantPermissionDefinition {
  code: string;
  module: string;
  resource: string;
  action: string;
  displayName: string;
  description: string;
  risk: TenantPermissionRisk;
  isAssignable: boolean;
}

export interface TenantRole {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  isActive: boolean;
  permissionCodes: string[];
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface TenantRoleInput {
  name: string;
  description: string;
  permissionCodes: string[];
  reason: string;
}

export type FacilitySiteKind = "Hospital" | "Campus" | "Branch" | "Clinic";

export interface CareFacilitySiteAssociation {
  id: string;
  careFacilityId: string;
  careFacilityName: string;
  careFacilityKind: string;
  isPrimary: boolean;
}

export interface FacilitySite {
  id: string;
  name: string;
  code: string | null;
  siteKind: FacilitySiteKind;
  parentSiteId: string | null;
  timeZoneId: string | null;
  isActive: boolean;
  careFacilities: CareFacilitySiteAssociation[];
}

export interface FacilitySiteInput {
  name: string;
  code: string | null;
  siteKind: FacilitySiteKind;
  parentSiteId: string | null;
  timeZoneId: string | null;
  isActive: boolean;
}
export interface HospitalAsset {
  id: string; hospitalId: string; assetTag: string; name: string; category: string;
  manufacturer: string | null; model: string | null; serialNumber: string | null;
  acquiredOn: string | null; location: string | null; isActive: boolean;
  createdAtUtc: string; updatedAtUtc: string;
}
export interface HospitalVendor {
  id: string;
  hospitalId: string;
  code: string;
  name: string;
  category: string;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface HospitalVendorInput {
  code: string;
  name: string;
  category: string;
  isActive: boolean;
}

export type ProcurementRequisitionStatus = "Draft" | "Submitted" | "Cancelled" | string;

export interface ProcurementRequisitionLine {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  sortOrder: number;
}

export interface ProcurementRequisition {
  id: string;
  hospitalId: string;
  requisitionNumber: string;
  title: string;
  justification: string | null;
  status: ProcurementRequisitionStatus;
  createdAtUtc: string;
  updatedAtUtc: string;
  lines: ProcurementRequisitionLine[];
}

export interface ProcurementRequisitionLineInput {
  description: string;
  quantity: number;
  unit: string;
}

export interface ProcurementRequisitionCreateInput {
  title: string;
  justification: string | null;
  lines: ProcurementRequisitionLineInput[];
}

export interface ProcurementRequisitionCancelInput {
  reason: string;
}

export interface HospitalAssetInput {
  assetTag: string; name: string; category: string; manufacturer: string | null;
  model: string | null; serialNumber: string | null; acquiredOn: string | null;
  location: string | null; isActive: boolean;
}
export interface HospitalAssetServiceRecord {
  id: string; hospitalId: string; assetId: string; activityType: string;
  referenceNumber: string | null; providerName: string | null; performedOn: string;
  nextDueOn: string | null; summary: string; notes: string | null;
  createdAtUtc: string; updatedAtUtc: string;
}
export interface HospitalAssetServiceRecordInput {
  activityType: string; referenceNumber: string | null; providerName: string | null;
  performedOn: string; nextDueOn: string | null; summary: string; notes: string | null;
}
export interface HospitalAssetServiceDue {
  hospitalId: string; assetId: string; assetTag: string; assetName: string;
  category: string; location: string | null; isActive: boolean;
  serviceRecordId: string; activityType: string; performedOn: string;
  nextDueOn: string; summary: string;
}

export interface Hospital {
  id: string;
  name: string;
  code: string | null;
}

export interface Patient {
  id: string;
  givenName: string;
  middleName: string | null;
  familyName: string | null;
  dateOfBirth: string | null;
  hospitalId: string;
  registeredAtUtc: string;
}

export interface PatientRegistrationInput {
  givenName: string;
  middleName: string | null;
  familyName: string | null;
  dateOfBirth: string | null;
}

export interface PatientDuplicateCandidate {
  patientId: string;
  givenName: string;
  middleName: string | null;
  familyName: string | null;
  dateOfBirth: string;
  registeredAtUtc: string;
  matchSignals: string[];
}

export interface PatientDuplicateCheck {
  evaluated: boolean;
  evaluationMessage: string | null;
  candidates: PatientDuplicateCandidate[];
  hasMoreCandidates: boolean;
}

export interface PatientIdentifier {
  id: string;
  patientId: string;
  hospitalId: string;
  typeCode: string;
  value: string;
  assignedAtUtc: string;
}

export interface PatientIdentifierLookup {
  patient: Patient;
  identifier: PatientIdentifier;
}

export interface PatientIdentifierPolicy {
  hospitalId: string;
  prefix: string;
  numberLength: number;
}

export interface PatientIdentifierPolicyInput {
  prefix: string;
  numberLength: number;
}

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(status === 401 ? "Your sign-in session is not authorized for the API." :
      status === 403 ? "Your account does not have permission for this operation." :
      status === 404 ? "The requested hospital or resource was not found." :
      status === 409 ? "The record or availability changed. Refresh the data and try again." :
      status === 400 ? "Some information was not accepted. Review the entered values and try again." :
      "The API request could not be completed.");
    this.name = "ApiError";
  }
}

function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

async function getJson<T>(
  baseUrl: string,
  path: string,
  accessToken: string,
  tenantId?: string
): Promise<T> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");

  const headers = new Headers({ Accept: "application/json", Authorization: `Bearer ${accessToken}` });
  if (tenantId) headers.set("X-Tenant-ID", tenantId);

  const response = await fetch(endpoint(baseUrl, path), {
    method: "GET",
    headers,
    cache: "no-store",
    credentials: "omit"
  });

  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}

export function listAuditEvents(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  query: AuditEventQuery
): Promise<Page<AuditEvent>> {
  const parameters = new URLSearchParams({
    fromUtc: query.fromUtc,
    toUtc: query.toUtc,
    page: String(query.page ?? 1),
    pageSize: String(query.pageSize ?? 50)
  });
  if (query.action?.trim()) parameters.set("action", query.action.trim());
  if (query.resourceType?.trim()) parameters.set("resourceType", query.resourceType.trim());
  if (query.resourceId?.trim()) parameters.set("resourceId", query.resourceId.trim());
  return getJson(baseUrl, `/api/v1/audit/events?${parameters.toString()}`, accessToken, tenantId);
}

export async function exportAuditEventsCsv(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  query: Omit<AuditEventQuery, "page" | "pageSize">
): Promise<Blob> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");

  const parameters = new URLSearchParams({
    fromUtc: query.fromUtc,
    toUtc: query.toUtc
  });
  if (query.action?.trim()) parameters.set("action", query.action.trim());
  if (query.resourceType?.trim()) parameters.set("resourceType", query.resourceType.trim());
  if (query.resourceId?.trim()) parameters.set("resourceId", query.resourceId.trim());

  const headers = new Headers({ Accept: "text/csv", Authorization: `Bearer ${accessToken}` });
  headers.set("X-Tenant-ID", tenantId);
  const response = await fetch(endpoint(baseUrl, `/api/v1/audit/events/export?${parameters.toString()}`), {
    method: "GET",
    headers,
    cache: "no-store",
    credentials: "omit"
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.blob();
}

export function getCurrentUserTenantContexts(
  baseUrl: string,
  accessToken: string,
  page = 1
): Promise<Page<UserTenantContext>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "100" });
  return getJson(baseUrl, `/api/v1/me/tenant-contexts?${parameters.toString()}`, accessToken);
}

export function getCurrentUserStaffContext(
  baseUrl: string,
  accessToken: string,
  tenantId: string
): Promise<CurrentStaffContext> {
  return getJson(baseUrl, "/api/v1/me/staff-context", accessToken, tenantId);
}

export function getHospitals(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  page = 1
): Promise<Page<Hospital>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "100" });
  return getJson(baseUrl, `/api/v1/hospitals?${parameters.toString()}`, accessToken, tenantId);
}

export function listHospitalAssets(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  query = "", page = 1, pageSize = 25
): Promise<Page<HospitalAsset>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (query.trim()) params.set("query", query.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets?${params.toString()}`,
    accessToken, tenantId);
}
export function listHospitalVendors(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  query = "", page = 1, pageSize = 25
): Promise<Page<HospitalVendor>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (query.trim()) params.set("query", query.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/vendors?${params.toString()}`,
    accessToken, tenantId);
}

export function createHospitalVendor(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: HospitalVendorInput
): Promise<HospitalVendor> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/vendors`,
    accessToken, tenantId, input);
}

export function updateHospitalVendor(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  vendorId: string, input: HospitalVendorInput
): Promise<HospitalVendor> {
  return putJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/vendors/${encodeURIComponent(vendorId)}`,
    accessToken, tenantId, input);
}

export function listProcurementRequisitions(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  status = "", page = 1, pageSize = 25
): Promise<Page<ProcurementRequisition>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status.trim()) params.set("status", status.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions?${params.toString()}`,
    accessToken, tenantId);
}

export function createProcurementRequisition(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: ProcurementRequisitionCreateInput
): Promise<ProcurementRequisition> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions`,
    accessToken, tenantId, input);
}

export function submitProcurementRequisition(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId: string
): Promise<ProcurementRequisition> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions/${encodeURIComponent(requisitionId)}/submit`,
    accessToken, tenantId);
}

export function cancelProcurementRequisition(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId: string,
  input: ProcurementRequisitionCancelInput
): Promise<ProcurementRequisition> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions/${encodeURIComponent(requisitionId)}/cancel`,
    accessToken, tenantId, input);
}


export function createHospitalAsset(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, input: HospitalAssetInput
): Promise<HospitalAsset> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets`,
    accessToken, tenantId, input);
}

export function updateHospitalAsset(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  assetId: string, input: HospitalAssetInput
): Promise<HospitalAsset> {
  return putJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets/${encodeURIComponent(assetId)}`,
    accessToken, tenantId, input);
}

export function listHospitalAssetServiceRecords(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, assetId: string,
  page = 1, pageSize = 25
): Promise<Page<HospitalAssetServiceRecord>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets/${encodeURIComponent(assetId)}/service-records?${params.toString()}`,
    accessToken, tenantId);
}

export function createHospitalAssetServiceRecord(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, assetId: string,
  input: HospitalAssetServiceRecordInput
): Promise<HospitalAssetServiceRecord> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets/${encodeURIComponent(assetId)}/service-records`,
    accessToken, tenantId, input);
}

export function listHospitalAssetServiceDue(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  page = 1, pageSize = 25
): Promise<Page<HospitalAssetServiceDue>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/assets/service-due?${params.toString()}`,
    accessToken, tenantId);
}

export function listFacilitySites(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  page = 1,
  pageSize = 100
): Promise<Page<FacilitySite>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return getJson(baseUrl, "/api/v1/facility-sites?" + parameters.toString(), accessToken, tenantId);
}

export function createFacilitySite(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  input: FacilitySiteInput
): Promise<FacilitySite> {
  return postJson(baseUrl, "/api/v1/facility-sites", accessToken, tenantId, input);
}

export function updateFacilitySite(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  siteId: string,
  input: FacilitySiteInput
): Promise<FacilitySite> {
  return putJson(baseUrl, "/api/v1/facility-sites/" + encodeURIComponent(siteId), accessToken, tenantId, input);
}

export function linkCareFacilityToSite(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  siteId: string,
  careFacilityId: string
): Promise<CareFacilitySiteAssociation> {
  return postJson(
    baseUrl,
    `/api/v1/facility-sites/${encodeURIComponent(siteId)}/care-facilities`,
    accessToken,
    tenantId,
    { careFacilityId }
  );
}

export function listTenantMemberships(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  page = 1
): Promise<Page<TenantMembership>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "50" });
  return getJson(baseUrl, `/api/v1/tenant/memberships?${parameters.toString()}`, accessToken, tenantId);
}

export function createTenantMembership(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  input: { issuer: string; subject: string; role: string; scopes: TenantMembershipScopeInput[] }
): Promise<TenantMembership> {
  return postJson(baseUrl, "/api/v1/tenant/memberships", accessToken, tenantId, input);
}

export function updateTenantMembership(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  input: { role: string; scopes: TenantMembershipScopeInput[] }
): Promise<TenantMembership> {
  return putJson(baseUrl, `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}`, accessToken, tenantId, input);
}

export function deactivateTenantMembership(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string
): Promise<TenantMembership> {
  return postJson(baseUrl, `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/deactivate`, accessToken, tenantId);
}

export function reactivateTenantMembership(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string
): Promise<TenantMembership> {
  return postJson(baseUrl, `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/reactivate`, accessToken, tenantId);
}

export function listTenantRoleAssignments(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string
): Promise<TenantRoleAssignment[]> {
  return getJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments`,
    accessToken,
    tenantId
  );
}

export function listTenantRoleAssignmentHistory(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  assignmentId: string,
  page = 1
): Promise<Page<TenantRoleAssignmentAudit>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "50" });
  return getJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments/${encodeURIComponent(assignmentId)}/history?${parameters.toString()}`,
    accessToken,
    tenantId
  );
}

export function createTenantRoleAssignment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  input: TenantRoleAssignmentCreateInput
): Promise<TenantRoleAssignment> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments`,
    accessToken,
    tenantId,
    input
  );
}

export function updateTenantRoleAssignmentScopes(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  assignmentId: string,
  input: TenantRoleAssignmentScopeUpdateInput
): Promise<TenantRoleAssignment> {
  return putJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments/${encodeURIComponent(assignmentId)}/scopes`,
    accessToken,
    tenantId,
    input
  );
}

export function revokeTenantRoleAssignment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  assignmentId: string,
  reason: string
): Promise<TenantRoleAssignment> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments/${encodeURIComponent(assignmentId)}/revoke`,
    accessToken,
    tenantId,
    { reason }
  );
}

export function expireTenantRoleAssignment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  membershipId: string,
  assignmentId: string,
  reason: string
): Promise<TenantRoleAssignment> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/memberships/${encodeURIComponent(membershipId)}/role-assignments/${encodeURIComponent(assignmentId)}/expire`,
    accessToken,
    tenantId,
    { reason }
  );
}

export function listTenantInvitations(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  page = 1
): Promise<Page<TenantInvitation>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "50" });
  return getJson(baseUrl, `/api/v1/tenant/invitations?${parameters.toString()}`, accessToken, tenantId);
}

export function createTenantInvitation(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  input: TenantInvitationCreateInput
): Promise<TenantInvitation> {
  return postJson(baseUrl, "/api/v1/tenant/invitations", accessToken, tenantId, input);
}

export function resendTenantInvitation(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  invitationId: string,
  reason: string
): Promise<TenantInvitation> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/invitations/${encodeURIComponent(invitationId)}/resend`,
    accessToken,
    tenantId,
    { reason }
  );
}

export function revokeTenantInvitation(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  invitationId: string,
  reason: string
): Promise<TenantInvitation> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/invitations/${encodeURIComponent(invitationId)}/revoke`,
    accessToken,
    tenantId,
    { reason }
  );
}

export function expireTenantInvitation(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  invitationId: string
): Promise<TenantInvitation> {
  return postJson(
    baseUrl,
    `/api/v1/tenant/invitations/${encodeURIComponent(invitationId)}/expire`,
    accessToken,
    tenantId
  );
}

export function acceptTenantInvitation(
  baseUrl: string,
  accessToken: string,
  secret: string
): Promise<TenantInvitationAcceptance> {
  return postUserJson(baseUrl, "/api/v1/invitations/accept", accessToken, { secret });
}

export function listTenantRoles(
  baseUrl: string,
  accessToken: string,
  tenantId: string
): Promise<TenantRole[]> {
  return getJson(baseUrl, "/api/v1/tenant/roles", accessToken, tenantId);
}

export function listAssignableTenantPermissions(
  baseUrl: string,
  accessToken: string,
  tenantId: string
): Promise<TenantPermissionDefinition[]> {
  return getJson(baseUrl, "/api/v1/tenant/roles/permissions", accessToken, tenantId);
}

export function createTenantRole(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  input: TenantRoleInput
): Promise<TenantRole> {
  return postJson(baseUrl, "/api/v1/tenant/roles", accessToken, tenantId, input);
}

export function updateTenantRole(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  roleId: string,
  input: TenantRoleInput
): Promise<TenantRole> {
  return putJson(baseUrl, `/api/v1/tenant/roles/${encodeURIComponent(roleId)}`, accessToken, tenantId, input);
}

export function deactivateTenantRole(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  roleId: string,
  reason: string
): Promise<TenantRole> {
  return postJson(baseUrl, `/api/v1/tenant/roles/${encodeURIComponent(roleId)}/deactivate`, accessToken, tenantId, { reason });
}

export function reactivateTenantRole(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  roleId: string,
  reason: string
): Promise<TenantRole> {
  return postJson(baseUrl, `/api/v1/tenant/roles/${encodeURIComponent(roleId)}/reactivate`, accessToken, tenantId, { reason });
}

export function searchPatients(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  query: string,
  page = 1
): Promise<Page<Patient>> {
  const parameters = new URLSearchParams({ query: query.trim(), page: String(page), pageSize: "25" });
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients?${parameters.toString()}`,
    accessToken,
    tenantId
  );
}


export function checkPatientDuplicateCandidates(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: PatientRegistrationInput
): Promise<PatientDuplicateCheck> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients/duplicate-candidates`,
    accessToken,
    tenantId,
    input
  );
}

export function registerPatient(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: PatientRegistrationInput
): Promise<Patient> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients`,
    accessToken,
    tenantId,
    input
  );
}

export function assignPatientMedicalRecordNumber(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  patientId: string
): Promise<PatientIdentifier> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients/${encodeURIComponent(patientId)}/identifiers/mrn`,
    accessToken,
    tenantId
  );
}

export function getPatientIdentifierPolicy(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string
): Promise<PatientIdentifierPolicy> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patient-identifier-policy`, accessToken, tenantId);
}

export function createPatientIdentifierPolicy(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: PatientIdentifierPolicyInput
): Promise<PatientIdentifierPolicy> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patient-identifier-policy`, accessToken, tenantId, input);
}

export async function findPatientByMrn(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  medicalRecordNumber: string
): Promise<PatientIdentifierLookup> {
  const value = medicalRecordNumber.trim();
  if (!value) throw new Error("Enter a medical record number to search.");
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients/by-mrn/${encodeURIComponent(value)}`,
    accessToken,
    tenantId
  );
}

async function postUserJson<T>(
  baseUrl: string,
  path: string,
  accessToken: string,
  body: unknown
): Promise<T> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");

  const response = await fetch(endpoint(baseUrl, path), {
    method: "POST",
    headers: new Headers({
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    }),
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "omit"
  });

  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}

async function postJson<T>(
  baseUrl: string,
  path: string,
  accessToken: string,
  tenantId: string,
  body?: unknown
): Promise<T> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");
  if (!tenantId.trim()) throw new Error("Select an active tenant before continuing.");

  const headers = new Headers({
    Accept: "application/json",
    Authorization: `Bearer ${accessToken}`,
    "X-Tenant-ID": tenantId
  });
  if (body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(endpoint(baseUrl, path), {
    method: "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    credentials: "omit"
  });

  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}


export interface AvailabilitySession {
  id: string;
  hospitalId: string;
  departmentId: string;
  providerStaffId: string;
  providerName: string;
  providerDesignation: string | null;
  localDate: string;
  startsAtUtc: string;
  endsAtUtc: string;
  slotDurationMinutes: number;
  timeZoneId: string;
  createdAtUtc: string;
}

export interface AppointmentSlot {
  startsAtUtc: string;
  endsAtUtc: string;
  isAvailable: boolean;
}

export interface Appointment {
  id: string;
  hospitalId: string;
  departmentId: string;
  patientId: string;
  providerStaffId: string;
  availabilitySessionId: string;
  slotStartsAtUtc: string;
  slotEndsAtUtc: string;
  status: "Booked" | "Cancelled" | "Completed" | "NoShow" | string;
  reason: string | null;
  createdAtUtc: string;
  rescheduledFromAppointmentId: string | null;
  timeZoneId?: string | null;
}

export interface AppointmentBookInput {
  availabilitySessionId: string;
  patientId: string;
  slotStartsAtUtc: string;
  reason: string | null;
}

export interface AppointmentPage extends Page<Appointment> {}

export interface StaffAssignment {
  id: string;
  hospitalId: string;
  departmentId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface StaffProfile {
  id: string;
  staffCode: string;
  givenName: string;
  middleName: string | null;
  familyName: string | null;
  providerDesignation: string | null;
  isActive: boolean;
  createdAtUtc: string;
  updatedAtUtc: string;
  assignments: StaffAssignment[];
}

export interface ClinicianIdentityLink {
  id: string;
  staffProfileId: string;
  userIdentityId: string;
  status: string;
  requestedAtUtc: string;
  approvedAtUtc: string | null;
  reasonCode: string | null;
}

export interface ProfessionalCredentialEvidence {
  id: string;
  staffProfileId: string;
  evidenceType: string;
  issuingAuthority: string;
  status: string;
  validFrom: string | null;
  validUntil: string | null;
  verifiedAtUtc: string | null;
  reviewReasonCode: string | null;
}

export interface ClinicalPrivilege {
  id: string;
  staffProfileId: string;
  hospitalId: string;
  departmentId: string | null;
  capabilityCode: string;
  status: string;
  effectiveFrom: string;
  effectiveUntil: string | null;
  revokedAtUtc: string | null;
  reasonCode: string | null;
}

export interface ClinicianIdentityLinkCreateInput {
  userIdentityId: string;
  reasonCode: string;
}

export interface CredentialEvidenceCreateInput {
  evidenceReference: string;
  evidenceType: string;
  issuingAuthority: string;
  validFrom: string | null;
  validUntil: string | null;
}

export interface ClinicalPrivilegeCreateInput {
  hospitalId: string;
  departmentId: string | null;
  capabilityCode: "opd.encounter.sign" | "opd.encounter.amend";
  effectiveFrom: string;
  effectiveUntil: string | null;
  reasonCode: string;
}

export interface QueueEntry {
  id: string;
  hospitalId: string;
  departmentId: string;
  queueDateLocal: string;
  tokenNumber: number;
  status: "Waiting" | "Called" | "InProgress" | "Completed" | "Cancelled" | "NoShow" | string;
  checkedInAtUtc: string;
  calledAtUtc: string | null;
  startedAtUtc: string | null;
  completedAtUtc: string | null;
}

export interface QueuePage extends Page<QueueEntry> {}

export interface BillingServiceItem {
  id:string; hospitalId:string; code:string; name:string; category:string; unitPrice:number; isActive:boolean;
}
export interface InvoiceLine { id:string; serviceCode:string; description:string; quantity:number; unitPrice:number; lineTotal:number; }
export interface BillingInvoice {
  id:string; hospitalId:string; queueEntryId:string; patientId:string; invoiceNumber:string;
  issuedAtUtc:string; status:"Issued"|"PartiallyPaid"|"Paid"|string; subtotal:number; amountPaid:number; balanceDue:number; lines:InvoiceLine[];
}

/** Minimum-necessary billing identity. DOB and other patient/chart fields are not returned. */
export interface BillingInvoicePatientIdentity {
  patientName: string;
  medicalRecordNumber: string | null;
}
export interface BillingPatientLedgerSearchInput {
  searchText: string;
  departmentId: string | null;
  page: number;
  pageSize: number;
}
export interface BillingPatientLedgerEntry {
  patientName: string;
  medicalRecordNumber: string | null;
  invoiceNumber: string;
  issuedAtUtc: string;
  status: string;
  subtotal: number;
  amountPaid: number;
  balanceDue: number;
}
export interface BillingPatientLedgerPage {
  items: BillingPatientLedgerEntry[];
  page: number;
  pageSize: number;
  totalCount: number;
}
export interface BillingPayment { id:string; invoiceId:string; receiptNumber:string; amount:number; method:string; reference:string|null; paidAtUtc:string; }
export interface PendingInvoiceVisit {
  tokenNumber: number;
  status: string;
  checkedInAtUtc: string;
}
export interface PendingInvoiceVisitPage {
  items: PendingInvoiceVisit[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface BillingReceipt { receiptNumber:string; invoiceNumber:string; hospitalId:string; patientId:string; amount:number; method:string; reference:string|null; paidAtUtc:string; }
export interface DailyCollectionReport { businessDate:string; timeZoneId:string; totalCollected:number; byMethod:Record<string,number>; paymentCount:number; }
export interface InvoiceLineInput { serviceItemId:string; quantity:number; }

export interface Department { id: string; hospitalId: string; name: string; code: string | null; }
export interface Ward { id: string; departmentId: string; name: string; }
export interface Room { id: string; wardId: string; name: string; }
export interface Bed { id: string; roomId: string; number: string; isActive: boolean; }

export function listBillingServiceItems(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string):Promise<BillingServiceItem[]> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/service-items`,accessToken,tenantId);
}

export function createBillingServiceItem(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,input:{code:string;name:string;category:string;unitPrice:number;isActive:boolean}):Promise<BillingServiceItem> {
  return postJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/service-items`,accessToken,tenantId,input);
}

export function listPendingInvoiceVisits(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  departmentId: string,
  businessDate: string,
  page = 1,
  pageSize = 5
): Promise<PendingInvoiceVisitPage> {
  const parameters = new URLSearchParams({
    departmentId,
    businessDate,
    page: String(page),
    pageSize: String(pageSize)
  });
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/visits/pending-invoice?${parameters.toString()}`,
    accessToken,
    tenantId
  );
}

export function getInvoiceForVisit(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,queueEntryId:string):Promise<BillingInvoice> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/visits/${encodeURIComponent(queueEntryId)}/invoice`,accessToken,tenantId);
}

export function getBillingInvoicePatientIdentity(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  invoiceId: string
): Promise<BillingInvoicePatientIdentity> {
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/invoices/${encodeURIComponent(invoiceId)}/patient-identity`,
    accessToken,
    tenantId
  );
}

export function searchBillingPatientLedger(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: BillingPatientLedgerSearchInput
): Promise<BillingPatientLedgerPage> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/patient-ledger/search`,
    accessToken,
    tenantId,
    input
  );
}

export function createBillingInvoice(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,input:{queueEntryId:string;lines:InvoiceLineInput[]}):Promise<BillingInvoice> {
  return postJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/invoices`,accessToken,tenantId,input);
}

export function listBillingPayments(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,invoiceId:string):Promise<BillingPayment[]> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/invoices/${encodeURIComponent(invoiceId)}/payments`,accessToken,tenantId);
}

export function recordBillingPayment(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,invoiceId:string,input:{amount:number;method:string;reference:string|null}):Promise<BillingPayment> {
  return postJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/invoices/${encodeURIComponent(invoiceId)}/payments`,accessToken,tenantId,input);
}

export function getBillingReceipt(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,paymentId:string):Promise<BillingReceipt> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/payments/${encodeURIComponent(paymentId)}/receipt`,accessToken,tenantId);
}

export function getDailyCollectionReport(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,businessDate:string,timeZoneId:string):Promise<DailyCollectionReport> {
  const parameters=new URLSearchParams({businessDate,timeZoneId});
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reports/daily-collection?${parameters.toString()}`,accessToken,tenantId);
}

export function listDepartments(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,page=1):Promise<Page<Department>> {
  const parameters=new URLSearchParams({page:String(page),pageSize:"100"});
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/departments?${parameters.toString()}`,accessToken,tenantId);
}

export function getHospital(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string):Promise<Hospital> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}`,accessToken,tenantId);
}
export function updateHospital(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,input:{name:string;code:string|null}):Promise<Hospital> {
  return putJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}`,accessToken,tenantId,input);
}
export function deleteHospital(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string):Promise<void> {
  return deleteJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}`,accessToken,tenantId);
}

export function getDepartment(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,departmentId:string):Promise<Department> {
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/departments/${encodeURIComponent(departmentId)}`,accessToken,tenantId);
}
export function updateDepartment(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,departmentId:string,input:{name:string;code:string|null}):Promise<Department> {
  return putJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/departments/${encodeURIComponent(departmentId)}`,accessToken,tenantId,input);
}
export function deleteDepartment(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,departmentId:string):Promise<void> {
  return deleteJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/departments/${encodeURIComponent(departmentId)}`,accessToken,tenantId);
}

export function listWards(baseUrl:string,accessToken:string,tenantId:string,departmentId:string,page=1,pageSize=100):Promise<Page<Ward>> {
  const parameters=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  return getJson(baseUrl,`/api/v1/departments/${encodeURIComponent(departmentId)}/wards?${parameters.toString()}`,accessToken,tenantId);
}
export function createWard(baseUrl:string,accessToken:string,tenantId:string,departmentId:string,name:string):Promise<Ward> {
  return postJson(baseUrl,`/api/v1/departments/${encodeURIComponent(departmentId)}/wards`,accessToken,tenantId,{name});
}
export function updateWard(baseUrl:string,accessToken:string,tenantId:string,departmentId:string,wardId:string,name:string):Promise<Ward> {
  return putJson(baseUrl,`/api/v1/departments/${encodeURIComponent(departmentId)}/wards/${encodeURIComponent(wardId)}`,accessToken,tenantId,{name});
}
export function deleteWard(baseUrl:string,accessToken:string,tenantId:string,departmentId:string,wardId:string):Promise<void> {
  return deleteJson(baseUrl,`/api/v1/departments/${encodeURIComponent(departmentId)}/wards/${encodeURIComponent(wardId)}`,accessToken,tenantId);
}

export function listRooms(baseUrl:string,accessToken:string,tenantId:string,wardId:string,page=1,pageSize=100):Promise<Page<Room>> {
  const parameters=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  return getJson(baseUrl,`/api/v1/wards/${encodeURIComponent(wardId)}/rooms?${parameters.toString()}`,accessToken,tenantId);
}
export function createRoom(baseUrl:string,accessToken:string,tenantId:string,wardId:string,name:string):Promise<Room> {
  return postJson(baseUrl,`/api/v1/wards/${encodeURIComponent(wardId)}/rooms`,accessToken,tenantId,{name});
}
export function updateRoom(baseUrl:string,accessToken:string,tenantId:string,wardId:string,roomId:string,name:string):Promise<Room> {
  return putJson(baseUrl,`/api/v1/wards/${encodeURIComponent(wardId)}/rooms/${encodeURIComponent(roomId)}`,accessToken,tenantId,{name});
}
export function deleteRoom(baseUrl:string,accessToken:string,tenantId:string,wardId:string,roomId:string):Promise<void> {
  return deleteJson(baseUrl,`/api/v1/wards/${encodeURIComponent(wardId)}/rooms/${encodeURIComponent(roomId)}`,accessToken,tenantId);
}

export function listBeds(baseUrl:string,accessToken:string,tenantId:string,roomId:string,page=1,pageSize=100):Promise<Page<Bed>> {
  const parameters=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  return getJson(baseUrl,`/api/v1/rooms/${encodeURIComponent(roomId)}/beds?${parameters.toString()}`,accessToken,tenantId);
}
export function createBed(baseUrl:string,accessToken:string,tenantId:string,roomId:string,input:{number:string;isActive:boolean}):Promise<Bed> {
  return postJson(baseUrl,`/api/v1/rooms/${encodeURIComponent(roomId)}/beds`,accessToken,tenantId,input);
}
export function updateBed(baseUrl:string,accessToken:string,tenantId:string,roomId:string,bedId:string,input:{number:string;isActive:boolean}):Promise<Bed> {
  return putJson(baseUrl,`/api/v1/rooms/${encodeURIComponent(roomId)}/beds/${encodeURIComponent(bedId)}`,accessToken,tenantId,input);
}
export function deleteBed(baseUrl:string,accessToken:string,tenantId:string,roomId:string,bedId:string):Promise<void> {
  return deleteJson(baseUrl,`/api/v1/rooms/${encodeURIComponent(roomId)}/beds/${encodeURIComponent(bedId)}`,accessToken,tenantId);
}

export function listQueue(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,departmentId:string,date:string,page=1):Promise<QueuePage> {
  const parameters=new URLSearchParams({departmentId,date,page:String(page),pageSize:"50"});
  return getJson(baseUrl,`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/queue?${parameters.toString()}`,accessToken,tenantId);
}

export interface WalkInCreateInput {
  departmentId: string;
  patientId: string;
  timeZoneId: string;
}


export function createAvailabilitySession(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: { departmentId: string; providerStaffId: string; localDate: string; startLocalTime: string; endLocalTime: string; slotDurationMinutes: number; timeZoneId: string }
): Promise<AvailabilitySession> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/availability-sessions`, accessToken, tenantId, input);
}

export function listAppointments(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  departmentId: string,
  fromDate: string,
  toDate: string,
  status?: string,
  providerStaffId?: string,
  page = 1
): Promise<AppointmentPage> {
  const parameters = new URLSearchParams({ departmentId, fromDate, toDate, page: String(page), pageSize: "25" });
  if (status) parameters.set("status", status);
  if (providerStaffId) parameters.set("providerStaffId", providerStaffId);
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments?${parameters.toString()}`, accessToken, tenantId);
}

export function cancelAppointment(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, appointmentId: string
): Promise<Appointment> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/cancel`, accessToken, tenantId);
}

export function rescheduleAppointment(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, appointmentId: string, input: AppointmentBookInput
): Promise<Appointment> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/reschedule`, accessToken, tenantId, input);
}

export function createStaffProfile(
  baseUrl: string, accessToken: string, tenantId: string,
  input: { staffCode: string; givenName: string; middleName: string | null; familyName: string | null; providerDesignation: string | null; hospitalId: string; departmentId: string | null; effectiveFrom: string }
): Promise<StaffProfile> {
  return postJson(baseUrl, "/api/v1/staff/", accessToken, tenantId, input);
}

export function updateStaffProfile(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string,
  input: { givenName: string; middleName: string | null; familyName: string | null; providerDesignation: string | null }
): Promise<StaffProfile> {
  return putJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}`, accessToken, tenantId, input);
}

export function setStaffProfileActive(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, isActive: boolean
): Promise<StaffProfile> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/${isActive ? "reactivate" : "deactivate"}`, accessToken, tenantId);
}

export function addStaffAssignment(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string,
  input: { hospitalId: string; departmentId: string | null; effectiveFrom: string }
): Promise<StaffAssignment> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/assignments`, accessToken, tenantId, input);
}

export function endStaffAssignment(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, assignmentId: string, effectiveTo: string
): Promise<StaffAssignment> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/assignments/${encodeURIComponent(assignmentId)}/end`, accessToken, tenantId, { effectiveTo });
}

export function listStaffProfiles(
  baseUrl: string, accessToken: string, tenantId: string, query?: string, page = 1
): Promise<Page<StaffProfile>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "100" });
  if (query) parameters.set("query", query);
  return getJson(baseUrl, `/api/v1/staff?${parameters.toString()}`, accessToken, tenantId);
}

export function listClinicianIdentityLinks(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string
): Promise<ClinicianIdentityLink[]> {
  return getJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/identity-links`, accessToken, tenantId);
}

export function requestClinicianIdentityLink(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, input: ClinicianIdentityLinkCreateInput
): Promise<ClinicianIdentityLink> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/identity-links`, accessToken, tenantId, input);
}

export function reviewClinicianIdentityLink(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, linkId: string,
  action: "approve" | "reject" | "revoke", reasonCode: string
): Promise<ClinicianIdentityLink> {
  return postJson(
    baseUrl,
    `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/identity-links/${encodeURIComponent(linkId)}/${action}`,
    accessToken,
    tenantId,
    { reasonCode }
  );
}

export function listProfessionalCredentialEvidence(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string
): Promise<ProfessionalCredentialEvidence[]> {
  return getJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/credentials`, accessToken, tenantId);
}

export function registerProfessionalCredentialEvidence(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, input: CredentialEvidenceCreateInput
): Promise<ProfessionalCredentialEvidence> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/credentials`, accessToken, tenantId, input);
}

export function reviewProfessionalCredentialEvidence(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, evidenceId: string,
  verified: boolean, reasonCode: string
): Promise<ProfessionalCredentialEvidence> {
  return postJson(
    baseUrl,
    `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/credentials/${encodeURIComponent(evidenceId)}/review`,
    accessToken,
    tenantId,
    { verified, reasonCode }
  );
}

export function revokeProfessionalCredentialEvidence(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, evidenceId: string, reasonCode: string
): Promise<ProfessionalCredentialEvidence> {
  return postJson(
    baseUrl,
    `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/credentials/${encodeURIComponent(evidenceId)}/revoke`,
    accessToken,
    tenantId,
    { reasonCode }
  );
}

export function listClinicalPrivileges(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string
): Promise<ClinicalPrivilege[]> {
  return getJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/privileges`, accessToken, tenantId);
}

export function requestClinicalPrivilege(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, input: ClinicalPrivilegeCreateInput
): Promise<ClinicalPrivilege> {
  return postJson(baseUrl, `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/privileges`, accessToken, tenantId, input);
}

export function reviewClinicalPrivilege(
  baseUrl: string, accessToken: string, tenantId: string, staffId: string, privilegeId: string,
  status: "Active" | "Suspended" | "Revoked" | "Expired", reasonCode: string
): Promise<ClinicalPrivilege> {
  return postJson(
    baseUrl,
    `/api/v1/staff/${encodeURIComponent(staffId)}/clinical/privileges/${encodeURIComponent(privilegeId)}/review`,
    accessToken,
    tenantId,
    { status, reasonCode }
  );
}

export function listAvailabilitySessions(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  date: string,
  departmentId?: string,
  page = 1
): Promise<Page<AvailabilitySession>> {
  const parameters = new URLSearchParams({ date, page: String(page), pageSize: "50" });
  if (departmentId) parameters.set("departmentId", departmentId);
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/availability-sessions?${parameters.toString()}`,
    accessToken,
    tenantId
  );
}

export function getAppointmentSlots(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  sessionId: string
): Promise<AppointmentSlot[]> {
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/availability-sessions/${encodeURIComponent(sessionId)}/slots`,
    accessToken,
    tenantId
  );
}

export function bookAppointment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: AppointmentBookInput
): Promise<Appointment> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments`,
    accessToken,
    tenantId,
    input
  );
}

export function getAppointment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  appointmentId: string
): Promise<Appointment> {
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}`,
    accessToken,
    tenantId
  );
}

export function checkInAppointment(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  appointmentId: string
): Promise<QueueEntry> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments/${encodeURIComponent(appointmentId)}/check-in`,
    accessToken,
    tenantId
  );
}

export function createWalkIn(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: WalkInCreateInput
): Promise<QueueEntry> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/queue/walk-ins`,
    accessToken,
    tenantId,
    input
  );
}


export type QueueAction = "call" | "recall" | "start" | "complete" | "cancel" | "noshow";
export interface QueueActionInput { reason?: string | null; }

export function transitionQueueEntry(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  queueEntryId: string,
  action: QueueAction,
  input: QueueActionInput = {}
): Promise<QueueEntry> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/queue/${encodeURIComponent(queueEntryId)}/${action}`,
    accessToken,
    tenantId,
    input
  );
}


export type OpdEncounterStatus = "InProgress" | "Signed" | "Closed" | "Cancelled" | string;
export interface OpdEncounterAmendment { id:string; reason:string; content:string; authorIssuer:string; authorSubject:string; createdAtUtc:string; }
export interface OpdEncounter {
  id:string; hospitalId:string; departmentId:string; patientId:string; queueEntryId:string;
  status:OpdEncounterStatus; chiefComplaint:string|null; history:string|null; examination:string|null;
  assessment:string|null; plan:string|null; createdByIssuer:string; createdBySubject:string;
  startedAtUtc:string; signedByIssuer:string|null; signedBySubject:string|null; signedAtUtc:string|null;
  closedAtUtc:string|null; cancellationReason:string|null; amendments:OpdEncounterAmendment[];
}
export interface OpdEncounterNoteInput { chiefComplaint:string|null; history:string|null; examination:string|null; assessment:string|null; plan:string|null; }
export interface OpdEncounterHistoryItem {
  id:string;
  departmentId:string;
  departmentName:string;
  status:OpdEncounterStatus;
  startedAtUtc:string;
  signedAtUtc:string|null;
  closedAtUtc:string|null;
  hasAmendments:boolean;
}
export interface OpdEncounterHistoryPage extends Page<OpdEncounterHistoryItem> {}

export interface OpdEncounterHistoryNoteAmendment {
  id: string;
  reason: string;
  content: string;
  createdAtUtc: string;
}

export interface OpdEncounterHistoryNote {
  id: string;
  hospitalId: string;
  departmentId: string;
  status: OpdEncounterStatus;
  chiefComplaint: string | null;
  history: string | null;
  examination: string | null;
  assessment: string | null;
  plan: string | null;
  startedAtUtc: string;
  signedAtUtc: string | null;
  closedAtUtc: string | null;
  amendments: OpdEncounterHistoryNoteAmendment[];
}

export interface OpdEncounterAmendmentInput { reason:string; content:string; }
export interface OpdEncounterCancelInput { reason:string; }

export type InpatientAdmissionRequestStatus = "Pending" | "Approved" | "Rejected" | "Cancelled" | string;
export interface InpatientAdmissionRequest {
  id: string;
  hospitalId: string;
  patientId: string;
  encounterId: string;
  sourceDepartmentId: string;
  requestedDepartmentId: string | null;
  reason: string;
  status: InpatientAdmissionRequestStatus;
  requestedByIssuer: string;
  requestedBySubject: string;
  requestedAtUtc: string;
  approvedAtUtc: string | null;
  approvedByIssuer: string | null;
  approvedBySubject: string | null;
  approvalReason: string | null;
  rejectedAtUtc: string | null;
  rejectedByIssuer: string | null;
  rejectedBySubject: string | null;
  rejectionReason: string | null;
  cancelledAtUtc: string | null;
  cancelledByIssuer: string | null;
  cancelledBySubject: string | null;
  cancellationReason: string | null;
  admissionId: string | null;
}
export interface InpatientAdmissionRequestPage extends Page<InpatientAdmissionRequest> {}

export interface InpatientBedBoardItem {
  departmentId: string;
  departmentName: string;
  wardId: string;
  wardName: string;
  roomId: string;
  roomName: string;
  bedId: string;
  bedNumber: string;
  isActive: boolean;
  isOccupied: boolean;
}
export interface InpatientBedBoardPage extends Page<InpatientBedBoardItem> {}
export interface InpatientAdmissionRequestCreateInput {
  encounterId: string;
  reason: string;
  requestedDepartmentId: string | null;
}
export interface InpatientAdmissionRequestDecisionInput { reason: string; }

export type PrescriptionStatus = "Draft" | "Signed" | "Cancelled" | string;
export interface MedicationCatalogueItem {
  id: string;
  hospitalId: string;
  code: string;
  displayName: string;
  genericName: string;
  brandName: string | null;
  dosageForm: string;
  strength: string;
  defaultRoute: string;
  isActive: boolean;
}
export interface MedicationCataloguePage extends Page<MedicationCatalogueItem> {}
export interface OpdPrescriptionItemInput {
  medicationCatalogueItemId: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string | null;
}
export interface OpdPrescriptionCreateInput {
  encounterId: string;
  reissueOfPrescriptionId: string | null;
  items: OpdPrescriptionItemInput[];
}
export interface OpdPrescriptionDraftUpdateInput {
  items: OpdPrescriptionItemInput[];
}
export interface OpdPrescriptionCancelInput {
  reason: string;
}
export interface OpdPrescriptionItem {
  id: string;
  medicationCatalogueItemId: string;
  medicationCode: string;
  medicationDisplayName: string;
  genericName: string;
  brandName: string | null;
  dosageForm: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string | null;
  sortOrder: number;
}
export interface PrescriptionPharmacyHandoff {
  id: string;
  eventType: string;
  status: string;
  createdAtUtc: string;
  acknowledgedAtUtc: string | null;
}
export interface PrescriptionPharmacyHandoffDecisionInput {
  reason?: string | null;
}
export interface OpdPrescription {
  id: string;
  hospitalId: string;
  departmentId: string;
  patientId: string;
  encounterId: string;
  prescriptionNumber: string;
  status: PrescriptionStatus;
  reissueOfPrescriptionId: string | null;
  prescriberIssuer: string;
  prescriberSubject: string;
  prescriberStaffProfileId: string | null;
  createdAtUtc: string;
  signedAtUtc: string | null;
  signedByIssuer: string | null;
  signedBySubject: string | null;
  cancelledAtUtc: string | null;
  cancelledByIssuer: string | null;
  cancelledBySubject: string | null;
  cancellationReason: string | null;
  items: OpdPrescriptionItem[];
  pharmacyHandoffs: PrescriptionPharmacyHandoff[];
}

/** Minimized, immutable medication snapshot returned by the Patient Chart history endpoint. */
export interface OpdPrescriptionHistoryLine {
  id: string;
  medicationDisplayName: string;
  genericName: string;
  brandName: string | null;
  dosageForm: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number;
  quantity: number;
  instructions: string | null;
}

/** A historical signed/cancelled prescription without patient or prescriber identity keys. */
export interface OpdPrescriptionHistoryItem {
  id: string;
  status: "Signed" | "Cancelled" | string;
  signedAtUtc: string | null;
  cancelledAtUtc: string | null;
  cancellationReason: string | null;
  reissueOfPrescriptionId: string | null;
  items: OpdPrescriptionHistoryLine[];
}

export interface OpdPrescriptionHistoryPage extends Page<OpdPrescriptionHistoryItem> {}

async function deleteJson(baseUrl:string,path:string,accessToken:string,tenantId:string):Promise<void> {
  if(!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if(!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");
  if(!tenantId.trim()) throw new Error("Select an active tenant before continuing.");
  const headers=new Headers({Accept:"application/json",Authorization:`Bearer ${accessToken}`,"X-Tenant-ID":tenantId});
  const response=await fetch(endpoint(baseUrl,path),{method:"DELETE",headers,cache:"no-store",credentials:"omit"});
  if(!response.ok) throw new ApiError(response.status);
}

async function putJson<T>(baseUrl:string,path:string,accessToken:string,tenantId:string,body:unknown):Promise<T> {
  if(!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if(!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");
  if(!tenantId.trim()) throw new Error("Select an active tenant before continuing.");
  const headers=new Headers({Accept:"application/json",Authorization:`Bearer ${accessToken}`,"X-Tenant-ID":tenantId,"Content-Type":"application/json"});
  const response=await fetch(endpoint(baseUrl,path),{method:"PUT",headers,body:JSON.stringify(body),cache:"no-store",credentials:"omit"});
  if(!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}
const opdQueueEncounterPath=(hospitalId:string,queueEntryId:string)=>`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/queue/${encodeURIComponent(queueEntryId)}/encounter`;
const opdEncounterPath=(hospitalId:string,encounterId:string)=>`/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/encounters/${encodeURIComponent(encounterId)}`;
export function getOpdEncounterForQueue(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,queueEntryId:string):Promise<OpdEncounter>{
  return getJson(baseUrl,opdQueueEncounterPath(hospitalId,queueEntryId),accessToken,tenantId);
}
export function createOpdEncounterFromQueue(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,queueEntryId:string):Promise<OpdEncounter>{
  return postJson(baseUrl,opdQueueEncounterPath(hospitalId,queueEntryId),accessToken,tenantId);
}
export function getOpdEncounter(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string):Promise<OpdEncounter>{
  return getJson(baseUrl,opdEncounterPath(hospitalId,encounterId),accessToken,tenantId);
}
export function updateOpdEncounterNote(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string,input:OpdEncounterNoteInput):Promise<OpdEncounter>{
  return putJson(baseUrl,`${opdEncounterPath(hospitalId,encounterId)}/note`,accessToken,tenantId,input);
}
export function signOpdEncounter(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string):Promise<OpdEncounter>{
  return postJson(baseUrl,`${opdEncounterPath(hospitalId,encounterId)}/sign`,accessToken,tenantId);
}
export function addOpdEncounterAmendment(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string,input:OpdEncounterAmendmentInput):Promise<OpdEncounter>{
  return postJson(baseUrl,`${opdEncounterPath(hospitalId,encounterId)}/amendments`,accessToken,tenantId,input);
}
export function closeOpdEncounter(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string):Promise<OpdEncounter>{
  return postJson(baseUrl,`${opdEncounterPath(hospitalId,encounterId)}/close`,accessToken,tenantId);
}
export function cancelOpdEncounter(baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,encounterId:string,input:OpdEncounterCancelInput):Promise<OpdEncounter>{
  return postJson(baseUrl,`${opdEncounterPath(hospitalId,encounterId)}/cancel`,accessToken,tenantId,input);
}

export function listOpdPatientClinicalHistory(
  baseUrl:string,
  accessToken:string,
  tenantId:string,
  hospitalId:string,
  patientId:string,
  departmentId?:string,
  page=1,
  pageSize=25
):Promise<OpdEncounterHistoryPage>{
  const query=new URLSearchParams({page:String(page),pageSize:String(pageSize)});
  if(departmentId)query.set("departmentId",departmentId);
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/patients/${encodeURIComponent(patientId)}/clinical-history?${query.toString()}`,
    accessToken,
    tenantId
  );
}

export function getOpdPatientHistoricalEncounter(
  baseUrl:string,
  accessToken:string,
  tenantId:string,
  hospitalId:string,
  patientId:string,
  encounterId:string
):Promise<OpdEncounterHistoryNote>{
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/patients/${encodeURIComponent(patientId)}/clinical-history/${encodeURIComponent(encounterId)}`,
    accessToken,
    tenantId
  );
}


export function createMedicationCatalogueItem(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: {
    code: string;
    displayName: string;
    genericName: string;
    brandName?: string | null;
    dosageForm: string;
    strength: string;
    defaultRoute: string;
  }
): Promise<MedicationCatalogueItem> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/medications/catalogue`,
    accessToken,
    tenantId,
    input
  );
}

export function listMedicationCatalogue(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  search = "",
  page = 1,
  pageSize = 25
): Promise<MedicationCataloguePage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (search.trim()) query.set("search", search.trim());
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/medications/catalogue?${query.toString()}`,
    accessToken,
    tenantId
  );
}

export function createOpdPrescriptionDraft(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: OpdPrescriptionCreateInput
): Promise<OpdPrescription> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions`,
    accessToken,
    tenantId,
    input
  );
}

export function listOpdPrescriptionsForEncounter(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  encounterId: string
): Promise<OpdPrescription[]> {
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/encounters/${encodeURIComponent(encounterId)}/prescriptions`,
    accessToken,
    tenantId
  );
}

export function listOpdPatientPrescriptionHistory(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  patientId: string,
  departmentId?: string,
  page = 1,
  pageSize = 25
): Promise<OpdPrescriptionHistoryPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (departmentId) query.set("departmentId", departmentId);
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/patients/${encodeURIComponent(patientId)}/prescriptions?${query.toString()}`,
    accessToken,
    tenantId
  );
}

export function updateOpdPrescriptionDraft(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  prescriptionId: string,
  input: OpdPrescriptionDraftUpdateInput
): Promise<OpdPrescription> {
  return putJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions/${encodeURIComponent(prescriptionId)}`,
    accessToken,
    tenantId,
    input
  );
}

export function signOpdPrescription(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  prescriptionId: string
): Promise<OpdPrescription> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions/${encodeURIComponent(prescriptionId)}/sign`,
    accessToken,
    tenantId
  );
}

export function cancelOpdPrescription(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  prescriptionId: string,
  input: OpdPrescriptionCancelInput
): Promise<OpdPrescription> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions/${encodeURIComponent(prescriptionId)}/cancel`,
    accessToken,
    tenantId,
    input
  );
}

export function acknowledgePharmacyHandoff(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  prescriptionId: string,
  handoffId: string
): Promise<OpdPrescription> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions/${encodeURIComponent(prescriptionId)}/pharmacy-handoffs/${encodeURIComponent(handoffId)}/acknowledge`,
    accessToken,
    tenantId
  );
}

export function rejectPharmacyHandoff(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  prescriptionId: string,
  handoffId: string,
  input: PrescriptionPharmacyHandoffDecisionInput
): Promise<OpdPrescription> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/opd/prescriptions/${encodeURIComponent(prescriptionId)}/pharmacy-handoffs/${encodeURIComponent(handoffId)}/reject`,
    accessToken,
    tenantId,
    input
  );
}

export function listInpatientAdmissionRequests(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  status?: string,
  page = 1,
  pageSize = 50,
  encounterId?: string
): Promise<InpatientAdmissionRequestPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status) query.set("status", status);
  if (encounterId) query.set("encounterId", encounterId);
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admission-requests?${query.toString()}`,
    accessToken,
    tenantId
  );
}

export function listInpatientBedBoard(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  page = 1,
  pageSize = 100
): Promise<InpatientBedBoardPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/beds?${query.toString()}`,
    accessToken,
    tenantId
  );
}

export function createInpatientAdmissionRequest(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  input: InpatientAdmissionRequestCreateInput
): Promise<InpatientAdmissionRequest> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admission-requests`,
    accessToken,
    tenantId,
    input
  );
}

export function approveInpatientAdmissionRequest(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  requestId: string,
  input: InpatientAdmissionRequestDecisionInput
): Promise<InpatientAdmissionRequest> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admission-requests/${encodeURIComponent(requestId)}/approve`,
    accessToken,
    tenantId,
    input
  );
}

export function rejectInpatientAdmissionRequest(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  requestId: string,
  input: InpatientAdmissionRequestDecisionInput
): Promise<InpatientAdmissionRequest> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admission-requests/${encodeURIComponent(requestId)}/reject`,
    accessToken,
    tenantId,
    input
  );
}

export function cancelInpatientAdmissionRequest(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  requestId: string,
  input: InpatientAdmissionRequestDecisionInput
): Promise<InpatientAdmissionRequest> {
  return postJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admission-requests/${encodeURIComponent(requestId)}/cancel`,
    accessToken,
    tenantId,
    input
  );
}

export function getDepartmentPatient(
  baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,departmentId:string,patientId:string
):Promise<Patient>{
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients/departments/${encodeURIComponent(departmentId)}/patients/${encodeURIComponent(patientId)}`,
    accessToken,
    tenantId
  );
}


export function getHospitalPatient(
  baseUrl:string,accessToken:string,tenantId:string,hospitalId:string,patientId:string
):Promise<Patient>{
  return getJson(
    baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/patients/${encodeURIComponent(patientId)}`,
    accessToken,
    tenantId
  );
}


export interface PlatformOperatorStatus {
  isPlatformOperator: boolean;
}

export interface PlatformTenant {
  id: string;
  name: string;
  slug: string;
  status: "Provisioning" | "Active" | "Suspended" | "Closed" | string;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface PlatformInitialTenantAdminInvitationInput {
  invitedEmail: string;
  expiresAtUtc: string | null;
  reason: string;
  idempotencyKey: string;
  initialRoleCode?: "TenantAdmin" | "SoloDoctor";
}

async function postPlatformJson<T>(baseUrl: string, path: string, accessToken: string, body: unknown): Promise<T> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new Error("A valid API access token is not available. Sign in again.");
  const response = await fetch(endpoint(baseUrl, path), {
    method: "POST",
    headers: new Headers({
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    }),
    body: JSON.stringify(body),
    cache: "no-store",
    credentials: "omit"
  });
  if (!response.ok) throw new ApiError(response.status);
  return response.json() as Promise<T>;
}

export function getPlatformOperatorStatus(baseUrl: string, accessToken: string): Promise<PlatformOperatorStatus> {
  return getJson(baseUrl, "/api/v1/platform/operator/status", accessToken);
}

export function listPlatformTenants(baseUrl: string, accessToken: string, page = 1): Promise<Page<PlatformTenant>> {
  const parameters = new URLSearchParams({ page: String(page), pageSize: "50" });
  return getJson(baseUrl, `/api/v1/platform/tenants?${parameters.toString()}`, accessToken);
}

export function bootstrapPlatformOperator(baseUrl: string, accessToken: string, bootstrapSecret: string): Promise<{status:string}> {
  return postPlatformJson(baseUrl, "/api/v1/platform/bootstrap/operator", accessToken, { bootstrapSecret });
}

export function createPlatformTenant(baseUrl: string, accessToken: string, name: string, slug: string): Promise<PlatformTenant> {
  return postPlatformJson(baseUrl, "/api/v1/platform/tenants", accessToken, { name, slug });
}

export function provisionInitialTenantAdministrator(baseUrl: string, accessToken: string, tenantId: string, issuer: string, subject: string): Promise<unknown> {
  return postPlatformJson(baseUrl, `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/initial-administrator`, accessToken, { issuer, subject });
}

export function createInitialTenantAdministratorInvitation(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  input: PlatformInitialTenantAdminInvitationInput
): Promise<TenantInvitation> {
  return postPlatformJson(
    baseUrl,
    `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/initial-administrator-invitations`,
    accessToken,
    input
  );
}

export function activatePlatformTenant(baseUrl: string, accessToken: string, tenantId: string): Promise<PlatformTenant> {
  return postPlatformJson(baseUrl, `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/activate`, accessToken, {});
}

export function suspendPlatformTenant(baseUrl: string, accessToken: string, tenantId: string): Promise<PlatformTenant> {
  return postPlatformJson(baseUrl, `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/suspend`, accessToken, {});
}

export function closePlatformTenant(baseUrl: string, accessToken: string, tenantId: string): Promise<PlatformTenant> {
  return postPlatformJson(baseUrl, `/api/v1/platform/tenants/${encodeURIComponent(tenantId)}/close`, accessToken, {});
}

export function createHospital(baseUrl: string, accessToken: string, tenantId: string, name: string, code: string | null): Promise<Hospital> {
  return postJson(baseUrl, "/api/v1/hospitals", accessToken, tenantId, { name, code });
}

export function createDepartment(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, name: string, code: string | null): Promise<Department> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/departments`, accessToken, tenantId, { name, code });
}

export interface PharmacyHandoffLineItem {
  id: string;
  medicationCatalogueItemId: string;
  medicationCode: string;
  medicationDisplayName: string;
  genericName: string;
  brandName: string | null;
  dosageForm: string;
  strength: string;
  dose: string;
  route: string;
  frequency: string;
  durationDays: number;
  prescribedQuantity: number;
  dispensedQuantity: number;
  reversedQuantity: number;
  returnedQuantity: number;
  reservedQuantity: number;
  remainingQuantity: number;
  instructions: string | null;
  sortOrder: number;
}

export interface PharmacyHandoffQueueItem {
  handoffId: string;
  prescriptionId: string;
  hospitalId: string;
  departmentId: string;
  patientId: string;
  encounterId: string;
  prescriptionNumber: string;
  prescriptionStatus: string;
  eventType: string;
  handoffStatus: string;
  createdAtUtc: string;
  signedAtUtc: string | null;
  validUntilUtc: string | null;
  acknowledgedAtUtc: string | null;
  rejectionReason: string | null;
  cancelledAtUtc: string | null;
  cancellationReason: string | null;
  fulfillmentStatus: string;
  openInterventionCount: number;
  items: PharmacyHandoffLineItem[];
  pharmacyHandoffs: PrescriptionPharmacyHandoff[];
}

export interface PharmacyStockLot {
  id: string;
  hospitalId: string;
  medicationCatalogueItemId: string;
  medicationCode: string;
  medicationDisplayName: string;
  genericName: string;
  dosageForm: string;
  strength: string;
  batchNumber: string;
  expiryDate: string;
  quantityOnHand: number;
  reservedQuantity: number;
  availableQuantity: number;
  unitCost: number;
  vendorReference: string | null;
  vendorId: string | null;
  grnReference: string | null;
  status: string;
  isRecalled: boolean;
  recallId: string | null;
  recallReason: string | null;
  quarantineReason: string | null;
  receivedAtUtc: string;
}

export interface PharmacyStockLotCreateInput {
  medicationCatalogueItemId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitCost: number;
  vendorReference?: string | null;
  grnReference?: string | null;
}

export interface PharmacyStockMovement {
  id: string;
  hospitalId: string;
  stockLotId: string;
  medicationCatalogueItemId: string;
  movementType: string;
  quantityDelta: number;
  reservedDelta: number;
  balanceOnHandAfter: number;
  balanceReservedAfter: number;
  referenceType: string | null;
  referenceId: string | null;
  reason: string | null;
  occurredAtUtc: string;
}

export interface PharmacyIntervention {
  id: string;
  hospitalId: string;
  prescriptionId: string;
  prescriptionItemId: string | null;
  reasonCode: string;
  severity: string;
  clarificationStatus: string;
  clinicalNote: string;
  resolutionNote: string | null;
  recordedAtUtc: string;
  resolvedAtUtc: string | null;
}

export interface PharmacyInterventionCreateInput {
  prescriptionItemId?: string | null;
  reasonCode: string;
  severity: string;
  clinicalNote: string;
  clarificationRequested?: boolean;
}

export interface PharmacyDispenseAllocation {
  id: string;
  stockLotId: string;
  batchNumber: string;
  expiryDate: string;
  quantityAllocated: number;
  quantityReturned: number;
  unitCost: number;
  stockReservationId: string | null;
}

export interface PharmacyDispenseItem {
  id: string;
  prescriptionItemId: string;
  prescribedMedicationCatalogueItemId: string;
  dispensedMedicationCatalogueItemId: string;
  dispensedMedicationCode: string;
  dispensedMedicationDisplayName: string;
  quantityDispensed: number;
  quantityReturned: number;
  quantityReversed: number;
  isSubstitution: boolean;
  substitutionReason: string | null;
  substitutionApprovedBy: string | null;
  interventionId: string | null;
  allocations: PharmacyDispenseAllocation[];
}

export interface PharmacyDispense {
  id: string;
  hospitalId: string;
  departmentId: string;
  patientId: string;
  prescriptionId: string;
  prescriptionNumber: string;
  dispenseNumber: string;
  status: string;
  isPartial: boolean;
  dispensedAtUtc: string;
  notes: string | null;
  items: PharmacyDispenseItem[];
}

export interface PharmacyDispenseLineInput {
  prescriptionItemId: string;
  quantity: number;
  substituteMedicationCatalogueItemId?: string | null;
  substitutionReason?: string | null;
  substitutionApprovedBy?: string | null;
  interventionId?: string | null;
  preferredStockLotId?: string | null;
}

export interface PharmacyDispenseCreateInput {
  lines: PharmacyDispenseLineInput[];
  idempotencyKey?: string | null;
  notes?: string | null;
}

export interface PharmacyDispenseReturn {
  id: string;
  hospitalId: string;
  dispenseId: string;
  prescriptionId: string;
  returnNumber: string;
  returnMode: string;
  reason: string;
  processedAtUtc: string;
}

export interface PharmacyDispenseReturnCreateInput {
  returnMode: string;
  reason: string;
  items: {
    dispenseAllocationId: string;
    quantity: number;
    disposition: string;
    conditionNote?: string | null;
  }[];
}

export interface PharmacyBatchRecall {
  id: string;
  hospitalId: string;
  medicationCatalogueItemId: string | null;
  medicationCode: string | null;
  medicationDisplayName: string | null;
  batchNumber: string;
  recallNumber: string;
  reason: string;
  regulatoryReference: string | null;
  status: string;
  lotsQuarantinedCount: number;
  unitsQuarantined: number;
  initiatedAtUtc: string;
  closedAtUtc: string | null;
  closureNotes: string | null;
}

export interface PharmacyRecallAffectedDispense {
  dispenseId: string;
  dispenseNumber: string;
  dispensedAtUtc: string;
  prescriptionId: string;
  prescriptionNumber: string;
  patientId: string;
  departmentId: string;
  stockLotId: string;
  batchNumber: string;
  medicationCatalogueItemId: string;
  medicationCode: string;
  medicationDisplayName: string;
  quantityAllocated: number;
  quantityReturned: number;
  netQuantityWithPatient: number;
}

export function listPharmacyHandoffs(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  status = "", search = "", page = 1, pageSize = 25
): Promise<Page<PharmacyHandoffQueueItem>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status.trim()) params.set("status", status.trim());
  if (search.trim()) params.set("search", search.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/handoffs?${params.toString()}`,
    accessToken, tenantId);
}

export function listPharmacyStockLots(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  options: { status?: string; search?: string; includeDepleted?: boolean; expiringSoonOnly?: boolean; page?: number; pageSize?: number } = {}
): Promise<Page<PharmacyStockLot>> {
  const params = new URLSearchParams({
    page: String(options.page ?? 1),
    pageSize: String(options.pageSize ?? 25),
    includeDepleted: String(Boolean(options.includeDepleted)),
    expiringSoonOnly: String(Boolean(options.expiringSoonOnly))
  });
  if (options.status?.trim()) params.set("status", options.status.trim());
  if (options.search?.trim()) params.set("search", options.search.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/inventory/lots?${params.toString()}`,
    accessToken, tenantId);
}

export function receivePharmacyStockLot(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, input: PharmacyStockLotCreateInput
): Promise<PharmacyStockLot> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/inventory/lots`,
    accessToken, tenantId, input);
}

export function recordPharmacyLotWastage(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, lotId: string,
  input: { quantity: number; reason: string }
): Promise<PharmacyStockLot> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/inventory/lots/${encodeURIComponent(lotId)}/wastage`,
    accessToken, tenantId, input);
}

export function quarantinePharmacyStockLot(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, lotId: string,
  input: { quarantine: boolean; reason: string }
): Promise<PharmacyStockLot> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/inventory/lots/${encodeURIComponent(lotId)}/quarantine`,
    accessToken, tenantId, input);
}

export function listPharmacyStockMovements(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  page = 1, pageSize = 25
): Promise<Page<PharmacyStockMovement>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/inventory/movements?${params.toString()}`,
    accessToken, tenantId);
}

export function listPharmacyInterventions(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, prescriptionId: string
): Promise<PharmacyIntervention[]> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/prescriptions/${encodeURIComponent(prescriptionId)}/interventions`,
    accessToken, tenantId);
}

export function createPharmacyIntervention(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, prescriptionId: string,
  input: PharmacyInterventionCreateInput
): Promise<PharmacyIntervention> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/prescriptions/${encodeURIComponent(prescriptionId)}/interventions`,
    accessToken, tenantId, input);
}

export function resolvePharmacyIntervention(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, prescriptionId: string,
  interventionId: string, input: { status: string; resolutionNote: string }
): Promise<PharmacyIntervention> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/prescriptions/${encodeURIComponent(prescriptionId)}/interventions/${encodeURIComponent(interventionId)}/resolve`,
    accessToken, tenantId, input);
}

export function createPharmacyDispense(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, prescriptionId: string,
  input: PharmacyDispenseCreateInput
): Promise<PharmacyDispense> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/prescriptions/${encodeURIComponent(prescriptionId)}/dispenses`,
    accessToken, tenantId, input);
}

export function listPharmacyDispenses(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  status = "", search = "", page = 1, pageSize = 25
): Promise<Page<PharmacyDispense>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status.trim()) params.set("status", status.trim());
  if (search.trim()) params.set("search", search.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/dispenses?${params.toString()}`,
    accessToken, tenantId);
}

export function createPharmacyDispenseReturn(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, dispenseId: string,
  input: PharmacyDispenseReturnCreateInput
): Promise<PharmacyDispenseReturn> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/dispenses/${encodeURIComponent(dispenseId)}/returns`,
    accessToken, tenantId, input);
}

export function listPharmacyRecalls(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  status = "", page = 1, pageSize = 25
): Promise<Page<PharmacyBatchRecall>> {
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (status.trim()) params.set("status", status.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/recalls?${params.toString()}`,
    accessToken, tenantId);
}

export function initiatePharmacyRecall(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { medicationCatalogueItemId?: string | null; batchNumber: string; reason: string; regulatoryReference?: string | null }
): Promise<PharmacyBatchRecall> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/recalls`,
    accessToken, tenantId, input);
}

export function getPharmacyRecallAffectedDispenses(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, recallId: string
): Promise<PharmacyRecallAffectedDispense[]> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/recalls/${encodeURIComponent(recallId)}/affected-dispenses`,
    accessToken, tenantId);
}

export function closePharmacyRecall(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, recallId: string,
  input: { closureNotes: string }
): Promise<PharmacyBatchRecall> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/pharmacy/recalls/${encodeURIComponent(recallId)}/close`,
    accessToken, tenantId, input);
}

export interface ProcurementQuotationLine {
  id: string;
  requisitionLineId: string | null;
  itemCode: string | null;
  description: string;
  quantity: number;
  unit: string;
  unitRate: number;
  taxPercent: number;
  lineSubtotal: number;
  lineTaxAmount: number;
  lineTotal: number;
  sortOrder: number;
}

export interface ProcurementQuotation {
  id: string;
  hospitalId: string;
  requisitionId: string;
  requisitionNumber: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  quotationNumber: string;
  vendorQuoteReference: string | null;
  validUntilDate: string;
  deliveryLeadDays: number;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  isSelected: boolean;
  selectionJustification: string | null;
  lines: ProcurementQuotationLine[];
}

export interface ProcurementQuotationComparison {
  hospitalId: string;
  requisitionId: string;
  requisitionNumber: string;
  requisitionTitle: string;
  requisitionStatus: string;
  selectedQuotationId: string | null;
  lowestTotalQuotationId: string | null;
  fastestDeliveryQuotationId: string | null;
  quotations: ProcurementQuotation[];
}

export interface PurchaseOrderLine {
  id: string;
  itemCode: string;
  description: string;
  unit: string;
  orderedQuantity: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  remainingQuantity: number;
  unitPrice: number;
  taxPercent: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  hospitalId: string;
  purchaseOrderNumber: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  requisitionId: string | null;
  quotationId: string | null;
  status: string;
  expectedDeliveryDate: string | null;
  subtotalAmount: number;
  taxAmount: number;
  totalAmount: number;
  lines: PurchaseOrderLine[];
}

export interface GoodsReceipt {
  id: string;
  hospitalId: string;
  grnNumber: string;
  purchaseOrderId: string;
  purchaseOrderNumber: string;
  vendorId: string;
  vendorName: string;
  targetStoreCode: string;
  supplierInvoiceOrChallanNumber: string;
  inspectionStatus: string;
  receivedAtUtc: string;
}

export interface InventoryStockLot {
  id: string;
  hospitalId: string;
  storeCode: string;
  departmentId: string | null;
  itemCode: string;
  description: string;
  unit: string;
  batchNumber: string | null;
  serialNumber: string | null;
  expiryDate: string | null;
  quantityOnHand: number;
  unitCost: number;
  totalCost: number;
}

export interface StoreStockMovement {
  id: string;
  hospitalId: string;
  stockLotId: string;
  storeCode: string;
  itemCode: string;
  movementType: string;
  quantityDelta: number;
  balanceAfter: number;
  totalCostDelta: number;
  reason: string | null;
  occurredAtUtc: string;
}

export interface InventoryValuationSummary {
  hospitalId: string;
  asOfDate: string;
  totalQuantityOnHand: number;
  totalValuationAmount: number;
  isReconciled: boolean;
}

export function approveProcurementRequisition(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId: string, notes = ""
): Promise<ProcurementRequisition> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions/${encodeURIComponent(requisitionId)}/approve`,
    accessToken, tenantId, { notes });
}

export function rejectProcurementRequisition(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId: string, reason: string
): Promise<ProcurementRequisition> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions/${encodeURIComponent(requisitionId)}/reject`,
    accessToken, tenantId, { reason });
}

export function listProcurementQuotations(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId = ""
): Promise<Page<ProcurementQuotation>> {
  const params = new URLSearchParams({ page: "1", pageSize: "25" });
  if (requisitionId.trim()) params.set("requisitionId", requisitionId.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/quotations?${params.toString()}`,
    accessToken, tenantId);
}

export function createProcurementQuotation(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: {
    requisitionId: string;
    vendorId: string;
    vendorQuoteReference?: string | null;
    validUntilDate: string;
    deliveryLeadDays: number;
    lines: { itemCode?: string | null; description: string; quantity: number; unit: string; unitRate: number; taxPercent: number }[];
  }
): Promise<ProcurementQuotation> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/quotations`,
    accessToken, tenantId, input);
}

export function compareProcurementQuotations(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requisitionId: string
): Promise<ProcurementQuotationComparison> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/requisitions/${encodeURIComponent(requisitionId)}/quotations/compare`,
    accessToken, tenantId);
}

export function selectProcurementQuotationWinner(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, quotationId: string, justification: string
): Promise<ProcurementQuotation> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/quotations/${encodeURIComponent(quotationId)}/select`,
    accessToken, tenantId, { justification });
}

export function listPurchaseOrders(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, status = ""
): Promise<Page<PurchaseOrder>> {
  const params = new URLSearchParams({ page: "1", pageSize: "25" });
  if (status.trim()) params.set("status", status.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/purchase-orders?${params.toString()}`,
    accessToken, tenantId);
}

export function createPurchaseOrder(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: {
    vendorId: string;
    requisitionId?: string | null;
    quotationId?: string | null;
    expectedDeliveryDate?: string | null;
    notes?: string | null;
    lines?: { itemCode?: string | null; description: string; unit: string; orderedQuantity: number; unitPrice: number; taxPercent: number }[] | null;
  }
): Promise<PurchaseOrder> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/purchase-orders`,
    accessToken, tenantId, input);
}

export function submitPurchaseOrder(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, purchaseOrderId: string
): Promise<PurchaseOrder> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/purchase-orders/${encodeURIComponent(purchaseOrderId)}/submit`,
    accessToken, tenantId, {});
}

export function approvePurchaseOrder(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, purchaseOrderId: string, notes = ""
): Promise<PurchaseOrder> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/purchase-orders/${encodeURIComponent(purchaseOrderId)}/approve`,
    accessToken, tenantId, { notes });
}

export function listGoodsReceipts(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<Page<GoodsReceipt>> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/goods-receipts?page=1&pageSize=25`,
    accessToken, tenantId);
}

export function createGoodsReceipt(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: {
    purchaseOrderId: string;
    targetStoreCode?: string;
    supplierInvoiceOrChallanNumber: string;
    inspectionStatus: string;
    inspectionNotes?: string | null;
    lines: {
      purchaseOrderLineId: string;
      receivedQuantity: number;
      acceptedQuantity: number;
      rejectedQuantity: number;
      rejectionReason?: string | null;
      batchNumber?: string | null;
      expiryDate?: string | null;
    }[];
  }
): Promise<GoodsReceipt> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/procurement/goods-receipts`,
    accessToken, tenantId, input);
}

export function listInventoryStockLots(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, storeCode = ""
): Promise<Page<InventoryStockLot>> {
  const params = new URLSearchParams({ page: "1", pageSize: "25" });
  if (storeCode.trim()) params.set("storeCode", storeCode.trim());
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/lots?${params.toString()}`,
    accessToken, tenantId);
}

export function listStoreStockMovements(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<Page<StoreStockMovement>> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/movements?page=1&pageSize=25`,
    accessToken, tenantId);
}

export function transferStoreInventory(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { sourceLotId: string; targetStoreCode: string; quantity: number; reason?: string | null }
): Promise<{ transferReferenceId: string }> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/transfers`,
    accessToken, tenantId, input);
}

export function adjustStoreInventory(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { stockLotId: string; quantityDelta: number; reason: string }
): Promise<StoreStockMovement> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/adjustments`,
    accessToken, tenantId, input);
}

export function writeOffInventoryStock(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { stockLotId: string; quantity: number; writeOffType: string; reason: string }
): Promise<StoreStockMovement> {
  return postJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/write-offs`,
    accessToken, tenantId, input);
}

export function getInventoryValuationSummary(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<InventoryValuationSummary> {
  return getJson(baseUrl,
    `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inventory/valuation`,
    accessToken, tenantId);
}

export interface PatientBillingCharge {
  id: string;
  hospitalId: string;
  departmentId: string;
  patientId: string;
  encounterType: string;
  queueEntryId: string | null;
  admissionId: string | null;
  chargeCategory: string;
  serviceItemId: string;
  serviceCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  discountAmount: number;
  provisionalTaxRatePercent: number;
  provisionalTaxAmount: number;
  netAmount: number;
  status: string;
  postedInvoiceId: string | null;
  capturedAtUtc: string;
}

export interface PatientAdvanceDeposit {
  id: string;
  hospitalId: string;
  patientId: string;
  currentBalance: number;
  totalCollected: number;
  totalApplied: number;
  totalRefunded: number;
  transactions: {
    id: string;
    transactionType: string;
    amount: number;
    balanceAfter: number;
    paymentMethod: string | null;
    receiptNumber: string;
    occurredAtUtc: string;
    notes: string | null;
  }[];
}

export interface BillingRefundRequest {
  id: string;
  hospitalId: string;
  departmentId: string;
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  requestNumber: string;
  documentType: string;
  amount: number;
  refundMethod: string | null;
  reason: string;
  status: string;
  creditNoteNumber: string | null;
  settlementReference: string | null;
  requestedBySubject: string;
  reviewedBySubject: string | null;
  documentNotice: string;
}

export interface BillingReconciliationBatch {
  id: string;
  hospitalId: string;
  departmentId: string | null;
  batchNumber: string;
  businessDate: string;
  shiftLabel: string;
  expectedCash: number;
  expectedUpi: number;
  expectedCard: number;
  expectedBankTransfer: number;
  expectedRefundsOut: number;
  expectedNetTotal: number;
  countedCash: number;
  countedUpi: number;
  countedCard: number;
  countedBankTransfer: number;
  countedNetTotal: number;
  varianceAmount: number;
  status: string;
}

export interface DepartmentBillingSummary {
  hospitalId: string;
  fromDate: string;
  toDate: string;
  totalInvoicedNet: number;
  totalCollected: number;
  totalRefunded: number;
  departments: {
    departmentId: string;
    departmentName: string;
    invoiceCount: number;
    netInvoiced: number;
    collectedAmount: number;
    outstandingBalance: number;
  }[];
}

export function listPatientBillingCharges(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, status = ""
): Promise<Page<PatientBillingCharge>> {
  const params = new URLSearchParams({ page: "1", pageSize: "25" });
  if (status.trim()) params.set("status", status.trim());
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/charges?${params.toString()}`, accessToken, tenantId);
}

export function createPatientBillingCharge(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: {
    departmentId: string;
    patientId: string;
    encounterType: string;
    queueEntryId?: string | null;
    admissionId?: string | null;
    chargeCategory: string;
    serviceItemId: string;
    quantity: number;
    discountAmount?: number;
    estimatedTaxRatePercent?: number | null;
  }
): Promise<PatientBillingCharge> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/charges`, accessToken, tenantId, input);
}

export function postChargesToInvoice(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, chargeIds: string[]
): Promise<{ id: string; invoiceNumber: string; netTotal: number }> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/charges/post-to-invoice`, accessToken, tenantId, {
    chargeIds,
    createSupplementalIfVisitInvoiceExists: false
  });
}

export function getPatientAdvanceDeposit(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string
): Promise<PatientAdvanceDeposit> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/patients/${encodeURIComponent(patientId)}/deposit`, accessToken, tenantId);
}

export function collectPatientAdvanceDeposit(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { amount: number; method: string; reference?: string | null; notes?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/patients/${encodeURIComponent(patientId)}/deposit/collect`, accessToken, tenantId, input);
}

export function allocatePatientAdvanceDeposit(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { invoiceId: string; amount: number; notes?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/patients/${encodeURIComponent(patientId)}/deposit/allocate`, accessToken, tenantId, input);
}

export function listBillingRefundRequests(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, status = ""
): Promise<Page<BillingRefundRequest>> {
  const params = new URLSearchParams({ page: "1", pageSize: "25" });
  if (status.trim()) params.set("status", status.trim());
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/refund-requests?${params.toString()}`, accessToken, tenantId);
}

export function createBillingRefundRequest(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, invoiceId: string,
  input: { documentType: string; amount: number; refundMethod?: string | null; reason: string }
): Promise<BillingRefundRequest> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/invoices/${encodeURIComponent(invoiceId)}/refund-requests`, accessToken, tenantId, input);
}

export function reviewBillingRefundRequest(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requestId: string,
  input: { approve: boolean; reviewNotes?: string | null }
): Promise<BillingRefundRequest> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/refund-requests/${encodeURIComponent(requestId)}/review`, accessToken, tenantId, input);
}

export function settleBillingRefundRequest(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, requestId: string,
  input: { settlementReference?: string | null }
): Promise<BillingRefundRequest> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/refund-requests/${encodeURIComponent(requestId)}/settle`, accessToken, tenantId, input);
}

export function listBillingReconciliations(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<Page<BillingReconciliationBatch>> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reconciliations?page=1&pageSize=25`, accessToken, tenantId);
}

export function openBillingReconciliation(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { businessDate: string; timeZoneId: string; shiftLabel: string; windowStartUtc: string; windowEndUtc: string; departmentId?: string | null }
): Promise<BillingReconciliationBatch> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reconciliations`, accessToken, tenantId, input);
}

export function submitBillingReconciliation(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, batchId: string,
  input: { countedCash: number; countedUpi: number; countedCard: number; countedBankTransfer: number; varianceNotes?: string | null }
): Promise<BillingReconciliationBatch> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reconciliations/${encodeURIComponent(batchId)}/submit`, accessToken, tenantId, input);
}

export function reviewBillingReconciliation(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, batchId: string,
  input: { approveAndClose: boolean; reviewNotes?: string | null }
): Promise<BillingReconciliationBatch> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reconciliations/${encodeURIComponent(batchId)}/review`, accessToken, tenantId, input);
}

export function getDepartmentBillingSummary(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, fromDate: string, toDate: string
): Promise<DepartmentBillingSummary> {
  const params = new URLSearchParams({ fromDate, toDate });
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/billing/reports/department-summary?${params.toString()}`, accessToken, tenantId);
}

// ---------------------------------------------------------------------------
// M06 IPD Bed Lifecycle, Discharge & Cancellation
// ---------------------------------------------------------------------------

export interface BedOperationalStatusItem {
  bedId: string;
  hospitalId: string;
  departmentId: string;
  departmentName: string;
  wardId: string;
  wardName: string;
  roomId: string;
  roomName: string;
  bedNumber: string;
  operationalStatus: string;
  reservationExpiresAtUtc: string | null;
  reservedForPatientId: string | null;
  statusReason: string | null;
  activeAdmissionId: string | null;
  activePatientId: string | null;
}

export interface WardOccupancySummaryItem {
  wardId: string;
  wardName: string;
  departmentId: string;
  departmentName: string;
  totalBeds: number;
  availableCount: number;
  reservedCount: number;
  occupiedCount: number;
  cleaningCount: number;
  blockedCount: number;
  outOfServiceCount: number;
}

export interface WardOccupancySummaryResponse {
  hospitalId: string;
  wards: WardOccupancySummaryItem[];
}

export function getWardOccupancySummary(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<WardOccupancySummaryResponse> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/occupancy`, accessToken, tenantId);
}

export function listOperationalBeds(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, status?: string
): Promise<{ items: BedOperationalStatusItem[] }> {
  const q = status ? `?status=${encodeURIComponent(status)}` : "";
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/operational${q}`, accessToken, tenantId);
}

export function reserveInpatientBed(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string,
  input: { patientId?: string | null; admissionRequestId?: string | null; holdMinutes?: number; reason: string }
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/reserve`, accessToken, tenantId, input);
}

export function releaseInpatientBedReservation(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/release-reservation`, accessToken, tenantId, { reason });
}

export function completeInpatientBedCleaning(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/complete-cleaning`, accessToken, tenantId, { reason });
}

export function blockInpatientBed(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/block`, accessToken, tenantId, { reason });
}

export function unblockInpatientBed(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/unblock`, accessToken, tenantId, { reason });
}

export function markInpatientBedOutOfService(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/out-of-service`, accessToken, tenantId, { reason });
}

export function returnInpatientBedToService(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bedId: string, reason: string
): Promise<BedOperationalStatusItem> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/inpatient/beds/${encodeURIComponent(bedId)}/return-to-service`, accessToken, tenantId, { reason });
}

export function cancelInpatientAdmission(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string, reason: string
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admissions/${encodeURIComponent(admissionId)}/cancel`, accessToken, tenantId, { reason });
}

export function dischargeInpatientAdmission(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { disposition: string; summary: string }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ipd/admissions/${encodeURIComponent(admissionId)}/discharge`, accessToken, tenantId, input);
}

// ---------------------------------------------------------------------------
// M08 Patient Chart Longitudinal History
// ---------------------------------------------------------------------------

export interface PatientAllergyDto {
  id: string;
  hospitalId: string;
  patientId: string;
  substance: string;
  category: string;
  reaction: string | null;
  severity: string;
  criticality: string;
  status: string;
  verifiedAtUtc: string | null;
}

export interface PatientProblemDto {
  id: string;
  hospitalId: string;
  patientId: string;
  narrativeDescription: string;
  verificationStatus: string;
  terminologyGovernanceStatus: string;
  clinicalStatus: string;
  onsetNotes: string | null;
}

export interface PatientMedicationHistoryDto {
  id: string;
  hospitalId: string;
  patientId: string;
  sourceKind: string;
  medicationName: string;
  dose: string | null;
  route: string | null;
  frequency: string | null;
  reconciliationStatus: string;
  reconciliationNotes: string | null;
}

export interface PatientLongitudinalChartDto {
  hospitalId: string;
  patientId: string;
  adr022TerminologyGateNotice: string;
  allergies: PatientAllergyDto[];
  problems: PatientProblemDto[];
  medicationHistory: PatientMedicationHistoryDto[];
  admissions: Array<{ admissionId: string; status: string; admittedAtUtc: string; dischargedAtUtc: string | null }>;
  vitals: Array<{ recordedAtUtc: string; temperatureC: number | null; systolicBp: number | null; diastolicBp: number | null; heartRateBpm: number | null; spO2Percent: number | null }>;
}

export function getPatientLongitudinalChart(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string, category?: string
): Promise<PatientLongitudinalChartDto> {
  const q = category ? `?category=${encodeURIComponent(category)}` : "";
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart${q}`, accessToken, tenantId);
}

export function createPatientAllergy(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { substance: string; category: string; reaction?: string; severity: string; criticality: string; verifyNow: boolean }
): Promise<PatientAllergyDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart/allergies`, accessToken, tenantId, input);
}

export function createPatientProblem(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { narrativeDescription: string; verificationStatus: string; terminologyGovernanceStatus: string; onsetNotes?: string }
): Promise<PatientProblemDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart/problems`, accessToken, tenantId, input);
}

export function createPatientMedicationHistory(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { sourceKind: string; medicationName: string; dose?: string; route?: string; frequency?: string; reconciliationStatus: string; reconciliationNotes?: string }
): Promise<PatientMedicationHistoryDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart/medications`, accessToken, tenantId, input);
}

// ---------------------------------------------------------------------------
// M09 Nursing Management & MAR
// ---------------------------------------------------------------------------

export interface NursingCensusItem {
  admissionId: string;
  patientId: string;
  departmentId: string | null;
  wardId: string | null;
  roomId: string | null;
  bedId: string | null;
  admittedAtUtc: string;
}

export interface NursingWorkspaceDto {
  hospitalId: string;
  admissionId: string;
  patientId: string;
  assessments: Array<{ id: string; assessmentType: string; shiftName: string; painScore: number | null; fallRiskLevel: string; acuityLevel: string; consciousnessLevel: string; notes: string | null; createdAtUtc: string }>;
  carePlans: Array<{ id: string; problemFocus: string; goalSummary: string; plannedInterventions: string; status: string }>;
  tasks: Array<{ id: string; title: string; category: string; priority: string; status: string; escalationReason: string | null; dueAtUtc: string }>;
  flowsheets: Array<{ id: string; recordedAtUtc: string; temperatureC: number | null; systolicBp: number | null; diastolicBp: number | null; heartRateBpm: number | null; spO2Percent: number | null; intakeMl: number | null; outputMl: number | null; notes: string | null }>;
  handovers: Array<{ id: string; fromShift: string; toShift: string; situation: string; background: string; assessment: string; recommendation: string; acknowledgedAtUtc: string | null }>;
  marEntries: Array<{ id: string; orderReference: string; medicationName: string; dose: string; route: string; scheduledSlot: string; status: string; identityConfirmed: boolean; exceptionReason: string | null; notes: string | null }>;
}

export function listNursingCensus(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<{ items: NursingCensusItem[] }> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/census`, accessToken, tenantId);
}

export function getNursingWorkspace(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string
): Promise<NursingWorkspaceDto> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/workspace`, accessToken, tenantId);
}

export function createNursingAssessment(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { assessmentType: string; shiftName: string; painScore?: number | null; fallRiskLevel: string; earlyWarningScore?: number | null; acuityLevel: string; consciousnessLevel: string; notes?: string | null; hasPressureInjuryRisk: boolean; pressureInjuryNotes?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/assessments`, accessToken, tenantId, input);
}

export function createNursingCarePlan(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { problemFocus: string; goalSummary: string; plannedInterventions: string }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/care-plans`, accessToken, tenantId, input);
}

export function createNursingTask(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { carePlanId?: string | null; title: string; category: string; priority: string; scheduledAtUtc: string; dueAtUtc: string; assignedToSubject?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/tasks`, accessToken, tenantId, input);
}

export function transitionNursingTask(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string, taskId: string,
  input: { status: string; reason?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/tasks/${encodeURIComponent(taskId)}/transition`, accessToken, tenantId, input);
}

export function createNursingFlowsheet(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { recordedAtUtc: string; temperatureC?: number | null; systolicBp?: number | null; diastolicBp?: number | null; heartRateBpm?: number | null; respiratoryRate?: number | null; spO2Percent?: number | null; painScore?: number | null; intakeMl?: number | null; outputMl?: number | null; notes?: string | null; isEscalated: boolean; escalationNotes?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/flowsheets`, accessToken, tenantId, input);
}

export function createNursingShiftHandover(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { fromShift: string; toShift: string; situation: string; background: string; assessment: string; recommendation: string }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/handovers`, accessToken, tenantId, input);
}

export function acknowledgeNursingShiftHandover(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string, handoverId: string, notes?: string
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/handovers/${encodeURIComponent(handoverId)}/acknowledge`, accessToken, tenantId, { notes: notes ?? null });
}

export function recordNursingMar(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, admissionId: string,
  input: { prescriptionId?: string | null; prescriptionItemId?: string | null; orderReference: string; medicationName: string; dose: string; route: string; scheduledSlot: string; administeredAtUtc: string; status: string; isPrn: boolean; isHighAlert: boolean; identityConfirmed: boolean; doubleCheckActorSubject?: string | null; exceptionReason?: string | null; notes?: string | null }
): Promise<unknown> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/nursing/admissions/${encodeURIComponent(admissionId)}/mar`, accessToken, tenantId, input);
}

// ---------------------------------------------------------------------------
// Wave 2A: Governance, Security, Privacy & Facility Operations (M01/M02/M31/M32/M21)
// ---------------------------------------------------------------------------

export interface TenantEntitlementDto {
  id: string;
  tenantId: string;
  moduleCode: string;
  isEnabled: boolean;
  activationGateStatus: string;
  gateNotes: string | null;
  updatedAtUtc: string;
}

export interface BreakGlassSessionDto {
  id: string;
  hospitalId: string | null;
  patientId: string | null;
  actorSubject: string;
  justification: string;
  status: string;
  startedAtUtc: string;
  expiresAtUtc: string;
  revokedAtUtc: string | null;
}

export interface DataSubjectRequestDto {
  id: string;
  patientId: string | null;
  requestType: string;
  status: string;
  details: string;
  resolutionNotes: string | null;
  requestedAtUtc: string;
}

export interface AssetMaintenanceWorkOrderDto {
  id: string;
  hospitalId: string;
  assetId: string;
  workOrderType: string;
  title: string;
  status: string;
  scheduledDueUtc: string;
}

export interface FacilityUtilityInspectionDto {
  id: string;
  hospitalId: string;
  utilityType: string;
  areaName: string;
  status: string;
  findings: string;
  inspectedAtUtc: string;
}

export function listTenantEntitlements(
  baseUrl: string, accessToken: string, tenantId: string
): Promise<TenantEntitlementDto[]> {
  return getJson(baseUrl, "/api/v1/governance/entitlements", accessToken, tenantId);
}

export function upsertTenantEntitlement(
  baseUrl: string, accessToken: string, tenantId: string,
  input: { moduleCode: string; isEnabled: boolean; activationGateStatus: string; gateNotes?: string }
): Promise<TenantEntitlementDto> {
  return putJson(baseUrl, "/api/v1/governance/entitlements", accessToken, tenantId, input);
}

export function listBreakGlassSessions(
  baseUrl: string, accessToken: string, tenantId: string
): Promise<BreakGlassSessionDto[]> {
  return getJson(baseUrl, "/api/v1/governance/break-glass", accessToken, tenantId);
}

export function startBreakGlassSession(
  baseUrl: string, accessToken: string, tenantId: string,
  input: { hospitalId?: string | null; patientId?: string | null; justification: string; durationMinutes: number }
): Promise<BreakGlassSessionDto> {
  return postJson(baseUrl, "/api/v1/governance/break-glass", accessToken, tenantId, input);
}

export function listDataSubjectRequests(
  baseUrl: string, accessToken: string, tenantId: string
): Promise<DataSubjectRequestDto[]> {
  return getJson(baseUrl, "/api/v1/governance/data-subject-requests", accessToken, tenantId);
}

export function createDataSubjectRequest(
  baseUrl: string, accessToken: string, tenantId: string,
  input: { patientId?: string | null; requestType: string; details: string }
): Promise<DataSubjectRequestDto> {
  return postJson(baseUrl, "/api/v1/governance/data-subject-requests", accessToken, tenantId, input);
}

export function listFacilityWorkOrders(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<AssetMaintenanceWorkOrderDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/facility-ops/work-orders`, accessToken, tenantId);
}

export function listFacilityUtilityInspections(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string
): Promise<FacilityUtilityInspectionDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/facility-ops/inspections`, accessToken, tenantId);
}

export function recordFacilityUtilityInspection(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { utilityType: string; areaName: string; status: string; findings: string }
): Promise<FacilityUtilityInspectionDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/facility-ops/inspections`, accessToken, tenantId, input);
}

// ---------------------------------------------------------------------------
// Wave 2B: Diagnostics & Acute Care (M07/M10/M11/M12/M13/M15/M16)
// ---------------------------------------------------------------------------

export interface LabOrderDto { id: string; patientId: string; orderNumber: string; testCode: string; testName: string; priority: string; status: string; specimenBarcode: string | null; resultSummary: string | null; }
export interface ImagingOrderDto { id: string; patientId: string; orderNumber: string; modality: string; studyDescription: string; status: string; dicomStudyUid: string | null; reportImpression: string | null; }
export interface BloodBankUnitDto { id: string; unitNumber: string; componentType: string; aboGroup: string; rhFactor: string; status: string; expiresAtUtc: string; }
export interface EmergencyVisitDto { id: string; patientId: string; triageAcuity: string; chiefComplaint: string; assignedBay: string | null; status: string; disposition: string | null; }
export interface OtBookingDto { id: string; patientId: string; theatreRoom: string; procedureName: string; status: string; whoChecklistCompleted: boolean; scheduledStartUtc: string; }
export interface IcuStayDto { id: string; patientId: string; bedCode: string; unitType: string; status: string; ventilatorMode: string | null; fio2Percent: number | null; apacheOrSofaScore: number | null; }
export interface SpecialtySessionDto { id: string; patientId: string; specialtyType: string; sessionSummary: string; status: string; performedAtUtc: string; }

export function listLabOrders(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<LabOrderDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/lis/orders`, accessToken, tenantId);
}
export function listImagingOrders(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<ImagingOrderDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ris/orders`, accessToken, tenantId);
}
export function listBloodBankUnits(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<BloodBankUnitDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/blood-bank/units`, accessToken, tenantId);
}
export function listEmergencyVisits(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<EmergencyVisitDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/emergency/visits`, accessToken, tenantId);
}
export function listOtBookings(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<OtBookingDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ot/bookings`, accessToken, tenantId);
}
export function completeOtChecklist(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, bookingId: string, checklistNotes: string): Promise<OtBookingDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/ot/bookings/${encodeURIComponent(bookingId)}/checklist`, accessToken, tenantId, { checklistNotes });
}
export function listIcuStays(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<IcuStayDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/icu/stays`, accessToken, tenantId);
}
export function listSpecialtySessions(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<SpecialtySessionDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/specialty/sessions`, accessToken, tenantId);
}

// ---------------------------------------------------------------------------
// Wave 3: Finance, Quality, Safety, Legal, Analytics, SLA, Templates, Commercial
// ---------------------------------------------------------------------------

export interface InsuranceClaimDto { id: string; payerName: string; schemeType: string; status: string; claimedAmount: number; approvedAmount: number | null; }
export interface GlJournalEntryDto { id: string; journalNumber: string; accountCode: string; debitAmount: number; creditAmount: number; narration: string; }
export interface QualityIndicatorDto { id: string; standardCode: string; indicatorName: string; compliancePercent: number; }
export interface SafetyEventDto { id: string; category: string; severity: string; description: string; status: string; }
export interface HospitalKpiSummaryDto { registeredPatients: number; activeAdmissions: number; openLabOrders: number; pendingInsuranceClaims: number; openSafetyEvents: number; }
export interface DocumentTemplateDto { id: string; templateCode: string; title: string; locale: string; versionNumber: number; isPublished: boolean; }

export function listInsuranceClaims(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<InsuranceClaimDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/insurance/claims`, accessToken, tenantId);
}
export function listGlJournals(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<GlJournalEntryDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/accounting/journals`, accessToken, tenantId);
}
export function listQualityIndicators(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<QualityIndicatorDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/quality/indicators`, accessToken, tenantId);
}
export function listSafetyEvents(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<SafetyEventDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/safety/events`, accessToken, tenantId);
}
export function getHospitalKpis(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<HospitalKpiSummaryDto> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/analytics/kpis`, accessToken, tenantId);
}
export function listDocumentTemplates(baseUrl: string, accessToken: string, tenantId: string): Promise<DocumentTemplateDto[]> {
  return getJson(baseUrl, "/api/v1/platform-ops/templates", accessToken, tenantId);
}

// ---------------------------------------------------------------------------
// Wave 4: Ecosystem, Interop & Gated Capabilities (M03/M04/M22-M25/M30/M38/M39)
// ---------------------------------------------------------------------------

export interface WaitlistEntryDto { id: string; patientId: string; departmentId: string; preferredDate: string; priority: string; status: string; }

export function listAppointmentWaitlist(baseUrl: string, accessToken: string, tenantId: string, hospitalId: string): Promise<WaitlistEntryDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/appointments/waitlist`, accessToken, tenantId);
}

export function queueInteropMessage(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string,
  input: { standard: string; direction: string; resourceType: string; externalRef: string }
): Promise<{ id: string; standard: string; status: string }> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/interoperability/messages`, accessToken, tenantId, input);
}

export interface StructuredDiagnosisDto {
  id: string;
  terminologySystem: string;
  code: string;
  displayTerm: string;
  diagnosisRole: string;
  clinicalStatus: string;
  amendsDiagnosisId: string | null;
  correctionReason: string | null;
  signedBySubject: string;
  signedAtUtc: string;
}

export function listStructuredDiagnoses(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string
): Promise<StructuredDiagnosisDto[]> {
  return getJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart/diagnoses`, accessToken, tenantId);
}

export function createStructuredDiagnosis(
  baseUrl: string, accessToken: string, tenantId: string, hospitalId: string, patientId: string,
  input: { terminologySystem: string; code: string; displayTerm: string; diagnosisRole: string; clinicalStatus: string }
): Promise<StructuredDiagnosisDto> {
  return postJson(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/clinical/patients/${encodeURIComponent(patientId)}/chart/diagnoses`, accessToken, tenantId, input);
}

export async function changeOwnPassword(
  baseUrl: string,
  accessToken: string,
  input: { currentPassword: string; newPassword: string; confirmPassword: string }
): Promise<{ outcome: string; description?: string }> {
  if (!baseUrl.trim()) throw new Error("The HeapCare API URL is not configured.");
  if (!accessToken.trim()) throw new ApiError(401);

  const response = await fetch(endpoint(baseUrl, "/api/v1/me/password"), {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(input)
  });

  if (!response.ok) {
    let message = `Password update failed (${response.status}).`;
    try {
      const problem = (await response.json()) as { detail?: string; title?: string };
      message = problem.detail || problem.title || message;
    } catch {
      // Keep fallback message
    }
    throw new Error(message);
  }

  return (await response.json()) as { outcome: string; description?: string };
}

export interface HospitalAnalyticsSummary {
  hospitalId: string;
  date: string;
  totalPatientsToday: number;
  waitingCount: number;
  inProgressCount: number;
  completedCount: number;
  revenueCollected: number;
  revenuePending: number;
  avgWaitMinutes: number;
  lowStockItems: number;
}

export async function getHospitalAnalyticsSummary(
  baseUrl: string,
  accessToken: string,
  tenantId: string,
  hospitalId: string,
  date?: string
): Promise<HospitalAnalyticsSummary> {
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  const response = await fetch(
    endpoint(baseUrl, `/api/v1/hospitals/${encodeURIComponent(hospitalId)}/analytics/summary${qs}`),
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        "X-Tenant-Id": tenantId,
      },
      cache: "no-store",
      credentials: "omit",
    }
  );
  if (!response.ok) {
    throw new Error(`Analytics summary request failed (${response.status}).`);
  }
  return (await response.json()) as HospitalAnalyticsSummary;
}
