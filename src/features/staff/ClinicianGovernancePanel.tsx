import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  listClinicalPrivileges,
  listClinicianIdentityLinks,
  listProfessionalCredentialEvidence,
  listTenantMemberships,
  registerProfessionalCredentialEvidence,
  requestClinicalPrivilege,
  requestClinicianIdentityLink,
  reviewClinicalPrivilege,
  reviewClinicianIdentityLink,
  reviewProfessionalCredentialEvidence,
  revokeProfessionalCredentialEvidence
} from "../../api/heapcare";
import type {
  ClinicalPrivilege,
  ClinicianIdentityLink,
  Department,
  ProfessionalCredentialEvidence,
  StaffProfile,
  TenantMembership
} from "../../api/heapcare";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  staff: StaffProfile;
  departments: Department[];
  permissions: string[];
  canReadAccounts: boolean;
  onBusyChange: (busy: boolean) => void;
}

const today = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "Your current role or organization scope does not permit this action.";
    if (error.status === 404) return "The staff record or governance item is outside your authorized scope.";
    if (error.status === 409) return error.message || "The record changed or a prerequisite is not satisfied. Refresh and review the current state.";
    return error.message;
  }
  return error instanceof Error ? error.message : "The clinical governance request could not be completed.";
}

function localDate(value: string | null): string {
  if (!value) return "Not set";
  return value.slice(0, 10);
}

function identityLabel(account: TenantMembership | undefined): string {
  return account ? `${account.subject} · ${account.role}` : "Linked tenant account";
}

async function listAllTenantAccounts(
  baseUrl: string,
  accessToken: string,
  tenantId: string
): Promise<TenantMembership[]> {
  const first = await listTenantMemberships(baseUrl, accessToken, tenantId, 1);
  if (first.totalPages <= 1) return first.items;
  const remaining = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, index) =>
      listTenantMemberships(baseUrl, accessToken, tenantId, index + 2)
    )
  );
  return [ ...first.items, ...remaining.flatMap(page => page.items) ];
}

export function ClinicianGovernancePanel({
  baseUrl, accessToken, tenantId, hospitalId, staff, departments, permissions, canReadAccounts, onBusyChange
}: Props) {
  const [links, setLinks] = useState<ClinicianIdentityLink[]>([]);
  const [credentials, setCredentials] = useState<ProfessionalCredentialEvidence[]>([]);
  const [privileges, setPrivileges] = useState<ClinicalPrivilege[]>([]);
  const [accounts, setAccounts] = useState<TenantMembership[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedIdentityId, setSelectedIdentityId] = useState("");
  const [identityReason, setIdentityReason] = useState("");
  const [decisionReason, setDecisionReason] = useState("");

  const [evidenceReference, setEvidenceReference] = useState("");
  const [evidenceType, setEvidenceType] = useState("Professional registration");
  const [issuingAuthority, setIssuingAuthority] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const [capabilityCode, setCapabilityCode] = useState<"opd.encounter.sign" | "opd.encounter.amend">("opd.encounter.sign");
  const [privilegeDepartmentId, setPrivilegeDepartmentId] = useState("");
  const [privilegeFrom, setPrivilegeFrom] = useState(today());
  const [privilegeUntil, setPrivilegeUntil] = useState("");
  const [privilegeReason, setPrivilegeReason] = useState("");

  const canReadIdentity = permissions.includes("clinician.identity.read") && permissions.includes("staff.read");
  const canRequestIdentity = permissions.includes("clinician.identity.link.request") && permissions.includes("staff.manage") && canReadIdentity;
  const canApproveIdentity = permissions.includes("clinician.identity.link.approve") && permissions.includes("staff.manage") && canReadIdentity;
  const canReadCredential = permissions.includes("clinician.credential.read") && permissions.includes("staff.read");
  const canManageCredential = permissions.includes("clinician.credential.manage") && permissions.includes("staff.manage") && canReadCredential;
  const canReadPrivilege = permissions.includes("clinician.privilege.read") && permissions.includes("staff.read");
  const canManagePrivilege = permissions.includes("clinician.privilege.manage") && permissions.includes("staff.manage") && canReadPrivilege;
  const permissionsKey = permissions.join("|");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextLinks, nextCredentials, nextPrivileges, memberPage] = await Promise.all([
        canReadIdentity ? listClinicianIdentityLinks(baseUrl, accessToken, tenantId, staff.id) : Promise.resolve([]),
        canReadCredential ? listProfessionalCredentialEvidence(baseUrl, accessToken, tenantId, staff.id) : Promise.resolve([]),
        canReadPrivilege ? listClinicalPrivileges(baseUrl, accessToken, tenantId, staff.id) : Promise.resolve([]),
        canReadAccounts ? listAllTenantAccounts(baseUrl, accessToken, tenantId) : Promise.resolve([])
      ]);
      setLinks(nextLinks);
      setCredentials(nextCredentials);
      setPrivileges(nextPrivileges);
      setAccounts(memberPage.filter(account => account.isActive && !!account.userIdentityId));
      setSelectedIdentityId(current => current || memberPage.find(account => account.isActive && account.userIdentityId)?.userIdentityId || "");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, [baseUrl, accessToken, tenantId, staff.id, canReadIdentity, canReadCredential, canReadPrivilege, canReadAccounts, permissionsKey]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function perform(action: () => Promise<unknown>, success: string) {
    if (saving) return;
    setSaving(true);
    onBusyChange(true);
    setError("");
    setNotice("");
    try {
      await action();
      await refresh();
      setNotice(success);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(false);
      onBusyChange(false);
    }
  }

  async function createIdentityLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canRequestIdentity || !canReadAccounts || !selectedIdentityId || !identityReason.trim()) return;
    await perform(
      () => requestClinicianIdentityLink(baseUrl, accessToken, tenantId, staff.id, {
        userIdentityId: selectedIdentityId,
        reasonCode: identityReason.trim()
      }),
      "Identity link request submitted for independent review."
    );
    setIdentityReason("");
  }

  async function createCredential(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManageCredential || !evidenceReference.trim() || !evidenceType.trim() || !issuingAuthority.trim()) return;
    if (!/^[A-Za-z0-9_-]{16,200}$/.test(evidenceReference.trim())) {
      setError("Evidence reference must be an opaque 16–200 character identifier using letters, numbers, hyphens or underscores. Do not enter a URL, file path, credential number or document content.");
      return;
    }
    await perform(
      () => registerProfessionalCredentialEvidence(baseUrl, accessToken, tenantId, staff.id, {
        evidenceReference: evidenceReference.trim(),
        evidenceType: evidenceType.trim(),
        issuingAuthority: issuingAuthority.trim(),
        validFrom: validFrom || null,
        validUntil: validUntil || null
      }),
      "Credential evidence metadata registered. A different authorized reviewer must verify it."
    );
    setEvidenceReference("");
    setIssuingAuthority("");
    setValidFrom("");
    setValidUntil("");
  }

  async function createPrivilege(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManagePrivilege || !privilegeReason.trim()) return;
    await perform(
      () => requestClinicalPrivilege(baseUrl, accessToken, tenantId, staff.id, {
        hospitalId,
        departmentId: privilegeDepartmentId || null,
        capabilityCode,
        effectiveFrom: privilegeFrom,
        effectiveUntil: privilegeUntil || null,
        reasonCode: privilegeReason.trim()
      }),
      "Clinical privilege request submitted. It remains non-active until an independent reviewer approves it."
    );
    setPrivilegeReason("");
  }

  const activeLinkExists = links.some(link => link.status === "Active");
  const todayValue = today();
  const verifiedCredentialExists = credentials.some(item =>
    item.status === "Verified" &&
    (!item.validFrom || item.validFrom <= todayValue) &&
    (!item.validUntil || item.validUntil >= todayValue)
  );
  const hasCurrentAssignmentFor = (privilege: ClinicalPrivilege) =>
    staff.isActive && staff.assignments.some(assignment =>
      assignment.hospitalId === privilege.hospitalId &&
      assignment.isActive &&
      assignment.effectiveFrom <= todayValue &&
      (!assignment.effectiveTo || assignment.effectiveTo >= todayValue) &&
      (!privilege.departmentId || !assignment.departmentId || assignment.departmentId === privilege.departmentId)
    );

  const hasIdentityAndCredentialPrerequisites =
    (!canReadIdentity || activeLinkExists) &&
    (!canReadCredential || verifiedCredentialExists);

  return <section className="clinician-governance-panel" aria-label={`Clinician governance for ${staff.staffCode}`}>
    <div className="clinician-governance-heading">
      <div><span className="eyebrow">CLINICAL GOVERNANCE</span><h4>Identity, credentials & clinical privileges</h4></div>
      <button type="button" className="secondary-action" onClick={() => void refresh()} disabled={loading || saving}>{loading ? "Refreshing…" : "Refresh"}</button>
    </div>
    <p className="helper-text">Manage the staff-to-account link, professional credential verification and effective-dated clinical capabilities as separate, independently reviewed steps. These records do not grant signing access until every authorization prerequisite is met.</p>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {notice && <p className="registration-success" role="status">{notice}</p>}
    {loading && <p className="inline-status">Loading authorized governance records…</p>}

    {!loading && (canReadIdentity || canRequestIdentity || canApproveIdentity) && <section className="governance-subpanel">
      <div className="governance-subpanel-heading"><h5>1. Clinician account identity</h5><span className="governance-step">Link ≠ permission</span></div>
      <p className="helper-text">A link is matched by the validated tenant account identity, never by email, display name or staff code. A different authorized person must approve it.</p>
      {canReadIdentity && <div className="governance-record-list">
        {links.length === 0 && <p className="inline-status">No identity link has been recorded for this staff profile.</p>}
        {links.map(link => {
          const account = accounts.find(value => value.userIdentityId === link.userIdentityId);
          return <article className="governance-record" key={link.id}>
            <div><strong>{identityLabel(account)}</strong><small>Requested {new Date(link.requestedAtUtc).toLocaleString()} · {link.reasonCode || "No reason code"}</small></div>
            <span className={`governance-status governance-status-${link.status.toLowerCase()}`}>{link.status}</span>
            {canApproveIdentity && decisionReason.trim() && link.status === "Pending" && <>
              <button type="button" disabled={saving} onClick={() => void perform(
                () => reviewClinicianIdentityLink(baseUrl, accessToken, tenantId, staff.id, link.id, "approve", decisionReason.trim()),
                "Identity link approved. Credential and clinical privilege checks remain separate."
              )}>Approve link</button>
              <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
                () => reviewClinicianIdentityLink(baseUrl, accessToken, tenantId, staff.id, link.id, "reject", decisionReason.trim()),
                "Identity link rejected."
              )}>Reject</button>
            </>}
            {canApproveIdentity && decisionReason.trim() && link.status === "Active" && <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
              () => reviewClinicianIdentityLink(baseUrl, accessToken, tenantId, staff.id, link.id, "revoke", decisionReason.trim()),
              "Identity link revoked."
            )}>Revoke link</button>}
          </article>;
        })}
      </div>}
      {canRequestIdentity && <form className="governance-form" onSubmit={createIdentityLink}>
        {canReadAccounts ? <>
          <div><label htmlFor={`identity-account-${staff.id}`}>Existing active tenant account *</label>
            <select id={`identity-account-${staff.id}`} value={selectedIdentityId} onChange={event => setSelectedIdentityId(event.target.value)} required>
              <option value="">Select an account</option>
              {accounts.map(account => <option key={account.userIdentityId} value={account.userIdentityId}>{account.subject} · {account.role}</option>)}
            </select>
          </div>
          <div><label htmlFor={`identity-reason-${staff.id}`}>Link request reason *</label><input id={`identity-reason-${staff.id}`} value={identityReason} onChange={event => setIdentityReason(event.target.value)} required maxLength={64} placeholder="e.g. verified_onboarding" /></div>
          <button type="submit" disabled={saving || !selectedIdentityId || !identityReason.trim()}>Request identity link</button>
        </> : <p className="action-prerequisite-hint">Account selection is restricted to tenant membership administrators. Ask a Hospital Admin to initiate the account link using the active tenant account directory.</p>}
      </form>}

    </section>}

    {!loading && (canReadCredential || canManageCredential) && <section className="governance-subpanel">
      <div className="governance-subpanel-heading"><h5>2. Professional credential evidence</h5><span className="governance-step">Metadata only</span></div>
      <p className="helper-text">Store only an opaque evidence reference and verification metadata. Document bytes, URLs, file paths, registration numbers and identity documents are not collected here.</p>
      {canReadCredential && <div className="governance-record-list">
        {credentials.length === 0 && <p className="inline-status">No credential evidence has been recorded.</p>}
        {credentials.map(item => <article className="governance-record" key={item.id}>
          <div><strong>{item.evidenceType} · {item.issuingAuthority}</strong><small>Valid {localDate(item.validFrom)} to {localDate(item.validUntil)} · {item.verifiedAtUtc ? `Verified ${new Date(item.verifiedAtUtc).toLocaleDateString()}` : "Not verified"}</small></div>
          <span className={`governance-status governance-status-${(item.status === "Verified" && item.validUntil && item.validUntil < todayValue ? "expired" : item.status === "Verified" && item.validFrom && item.validFrom > todayValue ? "not-yet-valid" : item.status).toLowerCase()}`}>
            {item.status === "Verified" && item.validUntil && item.validUntil < todayValue ? "Expired" : item.status === "Verified" && item.validFrom && item.validFrom > todayValue ? "Not yet valid" : item.status}
          </span>
          {canManageCredential && decisionReason.trim() && item.status === "Pending" && <>
            <button type="button" disabled={saving} onClick={() => void perform(
              () => reviewProfessionalCredentialEvidence(baseUrl, accessToken, tenantId, staff.id, item.id, true, decisionReason.trim()),
              "Credential evidence verified by an independent reviewer."
            )}>Verify evidence</button>
            <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
              () => reviewProfessionalCredentialEvidence(baseUrl, accessToken, tenantId, staff.id, item.id, false, decisionReason.trim()),
              "Credential evidence rejected."
            )}>Reject</button>
          </>}
          {canManageCredential && decisionReason.trim() && item.status === "Verified" && <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
            () => revokeProfessionalCredentialEvidence(baseUrl, accessToken, tenantId, staff.id, item.id, decisionReason.trim()),
            "Credential verification revoked."
          )}>Revoke verification</button>}
        </article>)}
      </div>}
      {canManageCredential && <form className="governance-form" onSubmit={createCredential}>
        <div><label htmlFor={`evidence-reference-${staff.id}`}>Opaque evidence reference *</label><input id={`evidence-reference-${staff.id}`} value={evidenceReference} onChange={event => setEvidenceReference(event.target.value)} minLength={16} maxLength={200} pattern="[A-Za-z0-9_-]{16,200}" required placeholder="Vault reference (not a URL or credential number)" /></div>
        <div><label htmlFor={`evidence-type-${staff.id}`}>Evidence type *</label><input id={`evidence-type-${staff.id}`} value={evidenceType} onChange={event => setEvidenceType(event.target.value)} required maxLength={64} /></div>
        <div><label htmlFor={`evidence-authority-${staff.id}`}>Issuing authority *</label><input id={`evidence-authority-${staff.id}`} value={issuingAuthority} onChange={event => setIssuingAuthority(event.target.value)} required maxLength={160} /></div>
        <div><label htmlFor={`evidence-valid-from-${staff.id}`}>Valid from</label><input id={`evidence-valid-from-${staff.id}`} type="date" value={validFrom} onChange={event => setValidFrom(event.target.value)} /></div>
        <div><label htmlFor={`evidence-valid-until-${staff.id}`}>Valid until</label><input id={`evidence-valid-until-${staff.id}`} type="date" min={validFrom || undefined} value={validUntil} onChange={event => setValidUntil(event.target.value)} /></div>
        <button type="submit" disabled={saving || evidenceReference.trim().length < 16 || !evidenceType.trim() || !issuingAuthority.trim()}>Register evidence</button>
      </form>}
    </section>}

    {!loading && (canReadPrivilege || canManagePrivilege) && <section className="governance-subpanel">
      <div className="governance-subpanel-heading"><h5>3. Clinical privileges</h5><span className="governance-step">Independent approval</span></div>
      <p className="helper-text">Privileges are hospital/department scoped and effective-dated. An active identity link, verified in-date credential and current staff assignment are required before activation.</p>
      {canReadPrivilege && <div className="governance-record-list">
        {privileges.length === 0 && <p className="inline-status">No clinical privilege requests have been recorded.</p>}
        {privileges.map(item => <article className="governance-record" key={item.id}>
          <div><strong>{item.capabilityCode}</strong><small>{departments.find(value => value.id === item.departmentId)?.name || "Hospital-wide"} · {localDate(item.effectiveFrom)} to {localDate(item.effectiveUntil)}</small></div>
          <span className={`governance-status governance-status-${(item.status === "Active" && item.effectiveUntil && item.effectiveUntil < todayValue ? "expired" : item.status).toLowerCase()}`}>
            {item.status === "Active" && item.effectiveUntil && item.effectiveUntil < todayValue ? "Expired" : item.status}
          </span>
          {canManagePrivilege && decisionReason.trim() && item.status === "Pending" && <button type="button" disabled={saving || !hasIdentityAndCredentialPrerequisites || !hasCurrentAssignmentFor(item)} aria-describedby={!hasIdentityAndCredentialPrerequisites || !hasCurrentAssignmentFor(item) ? `privilege-prerequisite-${item.id}` : undefined} onClick={() => void perform(
            () => reviewClinicalPrivilege(baseUrl, accessToken, tenantId, staff.id, item.id, "Active", decisionReason.trim()),
            "Clinical privilege activated. The API revalidated all linked identity, credential and assignment prerequisites."
          )}>Activate privilege</button>}
          {canManagePrivilege && decisionReason.trim() && item.status === "Active" && <>
            <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
              () => reviewClinicalPrivilege(baseUrl, accessToken, tenantId, staff.id, item.id, "Suspended", decisionReason.trim()),
              "Clinical privilege suspended."
            )}>Suspend</button>
            <button type="button" className="secondary-action" disabled={saving} onClick={() => void perform(
              () => reviewClinicalPrivilege(baseUrl, accessToken, tenantId, staff.id, item.id, "Revoked", decisionReason.trim()),
              "Clinical privilege revoked."
            )}>Revoke</button>
          </>}
          {canManagePrivilege && decisionReason.trim() && item.status === "Suspended" && <button type="button" disabled={saving || !hasIdentityAndCredentialPrerequisites || !hasCurrentAssignmentFor(item)} onClick={() => void perform(
            () => reviewClinicalPrivilege(baseUrl, accessToken, tenantId, staff.id, item.id, "Active", decisionReason.trim()),
            "Clinical privilege reactivated."
          )}>Reactivate</button>}
          {canManagePrivilege && item.status === "Pending" && (!hasIdentityAndCredentialPrerequisites || !hasCurrentAssignmentFor(item)) && <p className="action-prerequisite-hint" id={`privilege-prerequisite-${item.id}`}>Activation blocked until this staff profile has a current assignment at the requested hospital/department, an active identity link and verified in-date credential evidence. The API performs the final check.</p>}
        </article>)}
      </div>}
      {canManagePrivilege && <form className="governance-form" onSubmit={createPrivilege}>
        <div><label htmlFor={`privilege-capability-${staff.id}`}>Clinical capability *</label><select id={`privilege-capability-${staff.id}`} value={capabilityCode} onChange={event => setCapabilityCode(event.target.value as typeof capabilityCode)}>
          <option value="opd.encounter.sign">Sign OPD encounter</option>
          <option value="opd.encounter.amend">Amend signed OPD encounter</option>
        </select></div>
        <div><label htmlFor={`privilege-department-${staff.id}`}>Department scope</label><select id={`privilege-department-${staff.id}`} value={privilegeDepartmentId} onChange={event => setPrivilegeDepartmentId(event.target.value)}><option value="">Hospital-wide (subject to API scope checks)</option>{departments.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}</select></div>
        <div><label htmlFor={`privilege-from-${staff.id}`}>Effective from *</label><input id={`privilege-from-${staff.id}`} type="date" value={privilegeFrom} onChange={event => setPrivilegeFrom(event.target.value)} required /></div>
        <div><label htmlFor={`privilege-until-${staff.id}`}>Effective until</label><input id={`privilege-until-${staff.id}`} type="date" min={privilegeFrom} value={privilegeUntil} onChange={event => setPrivilegeUntil(event.target.value)} /></div>
        <div><label htmlFor={`privilege-reason-${staff.id}`}>Privilege request reason *</label><input id={`privilege-reason-${staff.id}`} value={privilegeReason} onChange={event => setPrivilegeReason(event.target.value)} required maxLength={64} /></div>
        <button type="submit" disabled={saving || !privilegeReason.trim()}>Request privilege</button>
      </form>}
    </section>}

    {!loading && (canApproveIdentity || canManageCredential || canManagePrivilege) && <div className="governance-review-reason">
      <label htmlFor={`governance-decision-reason-${staff.id}`}>Independent decision reason code</label>
      <input id={`governance-decision-reason-${staff.id}`} value={decisionReason} onChange={event => setDecisionReason(event.target.value)} maxLength={64} placeholder="e.g. evidence_checked" />
      <small>The API enforces different-actor review and records audit attribution. This field does not replace the server-side authorization checks.</small>
    </div>}
  </section>;
}
