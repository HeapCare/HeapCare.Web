import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { FormEvent } from "react";
import type { PlatformTenant, TenantInvitation } from "../../api/heapcare";
import {
  activatePlatformTenant,
  closePlatformTenant,
  createPlatformTenant,
  createInitialTenantAdministratorInvitation,
  listPlatformTenants,
  suspendPlatformTenant
} from "../../api/heapcare";

interface Props {
  baseUrl: string;
  accessToken: string;
  currentIssuer: string;
  onBusyChange: (busy: boolean) => void;
}

type LifecycleAction = "suspend" | "close";

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "The platform tenant operation could not be completed.";
}

function slugify(value: string): string {
  return value.normalize("NFKD").toLowerCase().trim()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function statusClass(status: string): string {
  switch (status) {
    case "Active": return "platform-status platform-status-active";
    case "Suspended": return "platform-status platform-status-suspended";
    case "Closed": return "platform-status platform-status-closed";
    default: return "platform-status platform-status-provisioning";
  }
}

export function PlatformTenantManagement({ baseUrl, accessToken, onBusyChange }: Props) {
  const [tenants, setTenants] = useState<PlatformTenant[]>([]);
  const [page, setPage] = useState(1);
  const tenantListRequestId = useRef(0);
  const currentPageRef = useRef(page);
  currentPageRef.current = page;
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [initialAdminEmails, setInitialAdminEmails] = useState<Record<string, string>>({});
  const [facilityTypes, setFacilityTypes] = useState<Record<string, "SoloDoctorClinic" | "SmallClinicWithStaff" | "LargeMultiSpecialtyHospital">>({});
  const [initialAdminInvitations, setInitialAdminInvitations] = useState<Record<string, TenantInvitation>>({});
  const [initialAdminIdempotencyKeys, setInitialAdminIdempotencyKeys] = useState<Record<string, string>>({});
  const [confirmTarget, setConfirmTarget] = useState<{ tenant: PlatformTenant; action: LifecycleAction } | null>(null);

  const refreshTenants = useCallback(async (targetPage = currentPageRef.current) => {
    const requestId = ++tenantListRequestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await listPlatformTenants(baseUrl, accessToken, targetPage);
      if (requestId !== tenantListRequestId.current) return;
      setTenants(result.items);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
    } catch (cause) {
      if (requestId === tenantListRequestId.current) setError(getErrorMessage(cause));
    } finally {
      if (requestId === tenantListRequestId.current) setLoading(false);
    }
  }, [baseUrl, accessToken]);

  useEffect(() => {
    void refreshTenants(page);
    return () => {
      tenantListRequestId.current += 1;
    };
  }, [baseUrl, accessToken, page, refreshTenants]);

  async function runOperation(action: () => Promise<void>, message: string) {
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
      setConfirmTarget(null);
      await refreshTenants();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const safeName = name.trim();
    const safeSlug = slugify(slug);
    if (!safeName || !safeSlug) {
      setError("Enter a tenant name and a valid URL-safe slug.");
      return;
    }
    await runOperation(async () => {
      await createPlatformTenant(baseUrl, accessToken, safeName, safeSlug);
      setName("");
      setSlug("");
      setSlugTouched(false);
    }, "Tenant created in Provisioning state. Provision its initial TenantAdmin to activate it.");
  }

  async function inviteInitialTenantAdministrator(tenant: PlatformTenant) {
    const invitedEmail = (initialAdminEmails[tenant.id] ?? "").trim();
    if (!invitedEmail) {
      setError("Enter the first administrator's verified email address.");
      return;
    }
    const invitationAlreadyIssued = initialAdminInvitations[tenant.id] &&
      initialAdminInvitations[tenant.id].status !== "Expired" &&
      initialAdminInvitations[tenant.id].status !== "Revoked";
    if (invitationAlreadyIssued) {
      setError("An initial administrator invitation already exists. Activate the tenant after the invitee accepts it.");
      return;
    }

    const idempotencyKey = initialAdminIdempotencyKeys[tenant.id] ?? `${tenant.id}-${Date.now()}`;
    setInitialAdminIdempotencyKeys(current => ({ ...current, [tenant.id]: idempotencyKey }));
    const facilityType = facilityTypes[tenant.id] ?? "LargeMultiSpecialtyHospital";
    const initialRoleCode: "TenantAdmin" | "SoloDoctor" =
      facilityType === "LargeMultiSpecialtyHospital" ? "TenantAdmin" : "SoloDoctor";
    const roleLabel = initialRoleCode === "SoloDoctor" ? "SoloDoctor" : "TenantAdmin";
    let created = false;
    await runOperation(async () => {
      const invitation = await createInitialTenantAdministratorInvitation(
        baseUrl,
        accessToken,
        tenant.id,
        {
          invitedEmail,
          expiresAtUtc: null,
          reason: `PlatformOperator invited the first ${roleLabel} (${facilityType}) through the single-use onboarding workflow.`,
          idempotencyKey,
          initialRoleCode
        }
      );
      setInitialAdminInvitations(current => ({ ...current, [tenant.id]: invitation }));
      setInitialAdminEmails(current => ({ ...current, [tenant.id]: "" }));
      created = true;
    }, `Initial ${roleLabel} invitation created. The tenant remains in Provisioning until the invite is accepted and you activate it.`);
    if (created) {
      setInitialAdminIdempotencyKeys(current => {
        const next = { ...current };
        delete next[tenant.id];
        return next;
      });
    }
  }

  async function activateProvisioningTenant(tenant: PlatformTenant) {
    await runOperation(async () => {
      await activatePlatformTenant(baseUrl, accessToken, tenant.id);
    }, "Tenant activated after initial administrator acceptance.");
  }

  async function confirmLifecycleChange() {
    if (!confirmTarget) return;
    const target = confirmTarget;
    await runOperation(async () => {
      if (target.action === "suspend") await suspendPlatformTenant(baseUrl, accessToken, target.tenant.id);
      else await closePlatformTenant(baseUrl, accessToken, target.tenant.id);
    }, target.action === "suspend" ? "Tenant suspended." : "Tenant closed permanently.");
  }

  async function activateSuspendedTenant(tenant: PlatformTenant) {
    await runOperation(async () => {
      await activatePlatformTenant(baseUrl, accessToken, tenant.id);
    }, "Tenant reactivated.");
  }

  return <section className="section platform-tenant-section" id="platform-tenants">
    <div className="section-heading"><div><label>HEAPCARE PLATFORM</label><h2>Tenant lifecycle administration</h2><p className="helper-text">Global customer tenant operations. Every action is protected by the persisted PlatformOperator policy and recorded by the API audit pipeline.</p></div></div>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {success && <p className="registration-success" role="status">{success}</p>}

    <div className="search-panel platform-create-panel">
      <div className="platform-panel-heading"><div><h3>Create a tenant</h3><p className="helper-text">New tenants start in Provisioning. They cannot use tenant-scoped APIs until the initial TenantAdmin is provisioned and the tenant is activated.</p></div></div>
      <form className="platform-create-form" onSubmit={submitCreate}>
        <div><label htmlFor="platform-tenant-name">Tenant name *</label><input id="platform-tenant-name" value={name} onChange={event=>{setName(event.target.value);if(!slugTouched)setSlug(slugify(event.target.value));}} maxLength={160} required disabled={busy}/></div>
        <div><label htmlFor="platform-tenant-slug">Tenant slug *</label><input id="platform-tenant-slug" value={slug} onChange={event=>{setSlug(event.target.value);setSlugTouched(true);}} maxLength={63} required disabled={busy}/><small>Lowercase letters, numbers and hyphens; maximum 63 characters and must be unique.</small></div>
        <div className="platform-form-actions"><button type="submit" disabled={busy || !name.trim() || !slugify(slug)}>{busy ? "Saving…" : "Create tenant"}</button></div>
      </form>
    </div>

    <div className="platform-list-panel">
      <div className="platform-panel-heading"><div><h3>Registered tenants</h3><p className="helper-text">{totalCount} tenant{totalCount === 1 ? "" : "s"} across the HeapCare platform</p></div><button type="button" className="clinical-secondary" onClick={() => void refreshTenants()} disabled={loading || busy}>Refresh</button></div>
      {loading ? <p className="inline-status" role="status">Loading platform tenants…</p> : tenants.length === 0 ? <p className="inline-status">No tenants have been registered yet.</p> :
        <div className="platform-tenant-list">{tenants.map(tenant => <article className="platform-tenant-card" key={tenant.id}>
          <div className="platform-tenant-card-header"><div><h4>{tenant.name}</h4><code>{tenant.slug}</code></div><span className={statusClass(tenant.status)}>{tenant.status}</span></div>
          <dl className="platform-tenant-meta"><div><dt>Tenant ID</dt><dd>{tenant.id}</dd></div><div><dt>Created</dt><dd>{formatDate(tenant.createdAtUtc)}</dd></div><div><dt>Updated</dt><dd>{formatDate(tenant.updatedAtUtc)}</dd></div></dl>
          {tenant.status === "Provisioning" && <div className="platform-provision-panel">
            <p>Invite the first tenant administrator by email. When email delivery and identity-provider provisioning are enabled, HeapCare creates their account with a temporary password (prompting a password change on first sign-in) and emails the acceptance link automatically.</p>
            {!initialAdminInvitations[tenant.id] || initialAdminInvitations[tenant.id].status === "Expired" || initialAdminInvitations[tenant.id].status === "Revoked" ? <>
              <label htmlFor={`facility-type-${tenant.id}`}>Facility type</label>
              <select
                id={`facility-type-${tenant.id}`}
                value={facilityTypes[tenant.id] ?? "LargeMultiSpecialtyHospital"}
                onChange={event => setFacilityTypes(current => ({ ...current, [tenant.id]: event.target.value as "SoloDoctorClinic" | "SmallClinicWithStaff" | "LargeMultiSpecialtyHospital" }))}
                disabled={busy}
              >
                <option value="SoloDoctorClinic">Solo Doctor / Independent Clinic (invites SoloDoctor)</option>
                <option value="SmallClinicWithStaff">Small Clinic with Staff (invites founding Doctor + Clinic Admin)</option>
                <option value="LargeMultiSpecialtyHospital">Large Multi-Specialty Hospital (invites TenantAdmin)</option>
              </select>
              <label htmlFor={`initial-admin-email-${tenant.id}`}>
                {(facilityTypes[tenant.id] ?? "LargeMultiSpecialtyHospital") === "LargeMultiSpecialtyHospital"
                  ? "Initial TenantAdmin email address"
                  : "Founding doctor email address"}
              </label>
              <input type="email" id={`initial-admin-email-${tenant.id}`} value={initialAdminEmails[tenant.id] ?? ""} onChange={event=>setInitialAdminEmails(current=>({...current,[tenant.id]:event.target.value}))} maxLength={254} autoComplete="email" disabled={busy}/>
              <div className="platform-form-actions"><button type="button" onClick={()=>inviteInitialTenantAdministrator(tenant)} disabled={busy || !(initialAdminEmails[tenant.id] ?? "").trim()}>{(facilityTypes[tenant.id] ?? "LargeMultiSpecialtyHospital") === "LargeMultiSpecialtyHospital" ? "Create TenantAdmin invitation" : (facilityTypes[tenant.id] === "SmallClinicWithStaff" ? "Create Clinic Admin + Doctor invitation" : "Create Solo Doctor invitation")}</button><button type="button" className="queue-action-danger" onClick={()=>setConfirmTarget({tenant,action:"close"})} disabled={busy}>Close tenant</button></div>
            </> : <div className="platform-invitation-status" role="status">
              <p>
                <strong>Initial administrator invitation:</strong>{" "}
                <span className={initialAdminInvitations[tenant.id].status === "Accepted" ? "platform-status platform-status-active" : "platform-status platform-status-provisioning"}>
                  {initialAdminInvitations[tenant.id].status}
                </span>
              </p>
              <p>Invited address: {initialAdminInvitations[tenant.id].invitedEmail}</p>
              <p>Expires: {formatDate(initialAdminInvitations[tenant.id].expiresAtUtc)}</p>
              {initialAdminInvitations[tenant.id].status === "Accepted" && <p className="registration-success">Invitation accepted — this tenant is ready to activate below.</p>}
              {initialAdminInvitations[tenant.id].localSecret ? <div>
                <label htmlFor={`initial-admin-secret-${tenant.id}`}>One-time development hand-off secret</label>
                <input id={`initial-admin-secret-${tenant.id}`} value={initialAdminInvitations[tenant.id].localSecret ?? ""} readOnly onFocus={event=>event.currentTarget.select()} />
                <small>Copy this once and deliver it only through an approved secure channel. It is not stored in clear text and cannot be re-displayed by retrying the request. The invitee can enter it on the <Link to="/accept-invitation">secure invitation acceptance page</Link> after signing in with the matching verified email.</small>
              </div> : initialAdminInvitations[tenant.id].deliveryStatus === "NotConfigured"
                ? <p className="inline-status">Delivery status: NotConfigured. No invitation email was sent. Configure an approved delivery adapter before real external onboarding.</p>
                : initialAdminInvitations[tenant.id].deliveryStatus === "Sent"
                ? <p className="registration-success">Delivery status: Sent. Invitation email was delivered via HTTPS email delivery. You will be notified when the invitee accepts.</p>
                : <p className="inline-status">Delivery status: {initialAdminInvitations[tenant.id].deliveryStatus}. The one-time secret is not returned again; rely on the configured delivery provider.</p>}
              <p>The tenant remains in Provisioning until the invited user accepts with their verified OIDC identity and a PlatformOperator activates the tenant.</p>
              <div className="platform-form-actions">
                <button type="button" className="queue-action-danger" onClick={()=>setConfirmTarget({tenant,action:"close"})} disabled={busy}>Close tenant</button>
              </div>
            </div>}
            <div className="platform-form-actions">
              <button type="button" onClick={()=>activateProvisioningTenant(tenant)} disabled={busy}>Activate after administrator acceptance</button>
            </div>
          </div>}
          {tenant.status === "Active" && <div className="platform-tenant-actions">
            <button type="button" className="clinical-secondary" onClick={()=>setConfirmTarget({tenant,action:"suspend"})} disabled={busy}>Suspend tenant</button>
            <button type="button" className="queue-action-danger" onClick={()=>setConfirmTarget({tenant,action:"close"})} disabled={busy}>Close tenant</button>
          </div>}
          {tenant.status === "Suspended" && <div className="platform-tenant-actions">
            <button type="button" onClick={()=>activateSuspendedTenant(tenant)} disabled={busy}>Reactivate tenant</button>
            <button type="button" className="queue-action-danger" onClick={()=>setConfirmTarget({tenant,action:"close"})} disabled={busy}>Close tenant</button>
          </div>}
          {tenant.status === "Closed" && <p className="platform-terminal-note">Closed tenants are terminal and cannot be reactivated.</p>}
          {confirmTarget?.tenant.id === tenant.id && <div className="platform-confirm" role="group" aria-labelledby={`platform-confirm-${tenant.id}`}>
            <p id={`platform-confirm-${tenant.id}`}>{confirmTarget.action === "close" ? "Permanently close" : "Suspend"} <strong>{tenant.name}</strong>? {confirmTarget.action === "close" ? "This action is terminal and cannot be undone." : "Tenant users will lose access until the tenant is reactivated."}</p>
            <div className="platform-form-actions"><button type="button" className="queue-action-danger" onClick={confirmLifecycleChange} disabled={busy}>{confirmTarget.action === "close" ? "Confirm close" : "Confirm suspension"}</button><button type="button" className="clinical-secondary" onClick={()=>setConfirmTarget(null)} disabled={busy}>Cancel</button></div>
          </div>}
        </article>)}</div>}
      {totalPages > 1 && <div className="pagination"><button type="button" onClick={()=>setPage(current=>Math.max(1,current-1))} disabled={loading||page<=1}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" onClick={()=>setPage(current=>Math.min(totalPages,current+1))} disabled={loading||page>=totalPages}>Next</button></div>}
    </div>
  </section>;
}
