import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  createFacilitySite,
  linkFacilitySiteCareFacility,
  listFacilitySites,
  updateFacilitySite
} from "../../api/heapcare";
import type {
  FacilitySite,
  FacilitySiteInput,
  UserTenantRoleAssignment
} from "../../api/heapcare";

const PAGE_SIZE = 100;
const SITE_KINDS: FacilitySite["siteKind"][] = ["Hospital", "Campus", "Branch", "Clinic"];

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  roleAssignments: UserTenantRoleAssignment[];
}

interface SiteFormState {
  name: string;
  code: string;
  siteKind: FacilitySite["siteKind"];
  parentSiteId: string;
  timeZoneId: string;
  isActive: boolean;
}

const EMPTY_FORM: SiteFormState = {
  name: "",
  code: "",
  siteKind: "Branch",
  parentSiteId: "",
  timeZoneId: "Asia/Kolkata",
  isActive: true
};

function hasTenantPermission(
  assignments: UserTenantRoleAssignment[],
  permission: string
): boolean {
  return assignments.some(assignment =>
    assignment.status === "Active" &&
    assignment.permissions.includes(permission) &&
    assignment.scopes.some(scope => scope.scopeType === "Tenant")
  );
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return "The site changed or conflicts with another record. Refresh the list and try again.";
  }
  if (error instanceof Error) return error.message;
  return "The site request could not be completed. Try again.";
}

function toInput(form: SiteFormState): FacilitySiteInput {
  return {
    name: form.name.trim(),
    code: form.code.trim() || null,
    siteKind: form.siteKind,
    parentSiteId: form.parentSiteId || null,
    timeZoneId: form.timeZoneId.trim() || null,
    isActive: form.isActive
  };
}

function uniqueCareFacilities(sites: FacilitySite[]) {
  const byId = new Map<string, { id: string; name: string; kind: string }>();
  for (const site of sites) {
    for (const link of site.careFacilities) {
      byId.set(link.careFacilityId, {
        id: link.careFacilityId,
        name: link.name,
        kind: link.kind
      });
    }
  }
  return [...byId.values()].sort((left, right) => left.name.localeCompare(right.name));
}

export function FacilitySiteManagement({
  baseUrl,
  accessToken,
  tenantId,
  roleAssignments
}: Props) {
  const canRead = hasTenantPermission(roleAssignments, "facility.read");
  const canWrite = hasTenantPermission(roleAssignments, "facility.write");
  const [sites, setSites] = useState<FacilitySite[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [editingSiteId, setEditingSiteId] = useState("");
  const [form, setForm] = useState<SiteFormState>(EMPTY_FORM);
  const [associationSiteId, setAssociationSiteId] = useState("");
  const [associationCareFacilityId, setAssociationCareFacilityId] = useState("");
  const [associationIsPrimary, setAssociationIsPrimary] = useState(true);

  useEffect(() => {
    if (!canRead) {
      setSites([]);
      setTotalCount(0);
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    listFacilitySites(baseUrl, accessToken, tenantId, 1, PAGE_SIZE)
      .then(result => {
        if (!active) return;
        setSites(result.items);
        setPage(result.page);
        setTotalCount(result.totalCount);
        setAssociationSiteId(current => result.items.some(site => site.id === current)
          ? current : result.items[0]?.id ?? "");
      })
      .catch(cause => {
        if (active) setError(getErrorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, canRead, refreshVersion]);

  const careFacilities = useMemo(() => uniqueCareFacilities(sites), [sites]);
  const selectedAssociationSite = sites.find(site => site.id === associationSiteId);
  const selectedAssociation = selectedAssociationSite?.careFacilities.find(
    item => item.careFacilityId === associationCareFacilityId
  );

  useEffect(() => {
    if (!careFacilities.some(item => item.id === associationCareFacilityId)) {
      setAssociationCareFacilityId(careFacilities[0]?.id ?? "");
    }
  }, [careFacilities, associationCareFacilityId]);

  function resetForm() {
    setEditingSiteId("");
    setForm(EMPTY_FORM);
  }

  function beginEdit(site: FacilitySite) {
    setEditingSiteId(site.id);
    setForm({
      name: site.name,
      code: site.code ?? "",
      siteKind: site.siteKind,
      parentSiteId: site.parentSiteId ?? "",
      timeZoneId: site.timeZoneId ?? "",
      isActive: site.isActive
    });
    setError("");
    setSuccess("");
  }

  async function submitSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !form.name.trim()) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      if (editingSiteId) {
        await updateFacilitySite(baseUrl, accessToken, tenantId, editingSiteId, toInput(form));
        setSuccess("Physical site updated.");
      } else {
        await createFacilitySite(baseUrl, accessToken, tenantId, toInput(form));
        setSuccess("Physical site created.");
      }
      resetForm();
      setRefreshVersion(value => value + 1);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function submitAssociation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !associationSiteId || !associationCareFacilityId) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await linkFacilitySiteCareFacility(
        baseUrl,
        accessToken,
        tenantId,
        associationSiteId,
        associationCareFacilityId,
        associationIsPrimary
      );
      setSuccess(
        associationIsPrimary
          ? "Operating facility linked and its primary site updated."
          : "Operating facility link saved."
      );
      setRefreshVersion(value => value + 1);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function loadMoreSites() {
    if (!canRead || loadingMore || sites.length >= totalCount) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    setError("");
    try {
      const result = await listFacilitySites(baseUrl, accessToken, tenantId, nextPage, PAGE_SIZE);
      setSites(current => {
        const knownIds = new Set(current.map(site => site.id));
        return [...current, ...result.items.filter(site => !knownIds.has(site.id))];
      });
      setPage(result.page);
      setTotalCount(result.totalCount);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoadingMore(false);
    }
  }

  if (!canRead) {
    return null;
  }

  return (
    <section className="search-panel facility-sites-panel" aria-labelledby="facility-sites-title">
      <div className="facility-sites-heading">
        <div>
          <label>TENANT-WIDE CONFIGURATION</label>
          <h3 id="facility-sites-title">Physical sites and branches</h3>
          <p>Manage care-delivery locations separately from the Hospital hierarchy. A parent site or operating-facility link does not grant access to its records.</p>
        </div>
        <span className="facility-sites-count">{totalCount} site{totalCount === 1 ? "" : "s"}</span>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
      {loading && <p className="inline-status" role="status">Loading physical sites…</p>}

      {!loading && sites.length === 0 && (
        <p className="inline-status">No physical sites are registered for this tenant yet. Existing Hospitals appear here automatically after the registry migration.</p>
      )}

      {sites.length > 0 && (
        <div className="facility-sites-list" aria-label="Physical site registry">
          {sites.map(site => (
            <article className="facility-sites-row" key={site.id}>
              <div className="facility-sites-row-main">
                <div className="facility-sites-title-line">
                  <strong>{site.name}</strong>
                  <span className="facility-site-kind">{site.siteKind}</span>
                  <span className={site.isActive ? "facility-site-state-active" : "facility-site-state-inactive"}>
                    {site.isActive ? "Active" : "Inactive"}
                  </span>
                </div>
                <p>
                  {site.code ? "Code · " + site.code : "No site code"}
                  {site.parentSiteId ? " · Parent site " + (sites.find(parent => parent.id === site.parentSiteId)?.name ?? "outside the current page") : " · Top-level site"}
                  {site.timeZoneId ? " · " + site.timeZoneId : ""}
                </p>
                {site.careFacilities.length > 0 ? (
                  <ul className="facility-sites-associations">
                    {site.careFacilities.map(link => (
                      <li key={link.careFacilityId}>
                        {link.name} <span>{link.kind}</span>
                        {link.isPrimary && <strong>Primary site</strong>}
                      </li>
                    ))}
                  </ul>
                ) : <small>No operating facility is associated with this site.</small>}
              </div>
              {canWrite && (
                <button
                  type="button"
                  className="clinical-secondary"
                  onClick={() => beginEdit(site)}
                  disabled={busy}
                  aria-label={"Edit " + site.name}
                >
                  Edit
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {sites.length < totalCount && (
        <div className="facility-sites-load-more" aria-live="polite">
          <span>Showing {sites.length} of {totalCount} sites</span>
          <button type="button" className="clinical-secondary" onClick={() => void loadMoreSites()} disabled={loadingMore || busy}>
            {loadingMore ? "Loading more sites…" : "Load more sites"}
          </button>
        </div>
      )}

      {canWrite && (
        <div className="facility-sites-editor">
          <h4>{editingSiteId ? "Update physical site" : "Add a physical site"}</h4>
          <form className="facility-sites-form" onSubmit={submitSite}>
            <div>
              <label htmlFor="facility-site-name">Site name *</label>
              <input id="facility-site-name" value={form.name} maxLength={200} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} required disabled={busy} />
            </div>
            <div>
              <label htmlFor="facility-site-code">Site code</label>
              <input id="facility-site-code" value={form.code} maxLength={50} onChange={event => setForm(current => ({ ...current, code: event.target.value.toUpperCase() }))} disabled={busy} />
            </div>
            <div>
              <label htmlFor="facility-site-kind">Site type</label>
              <select id="facility-site-kind" value={form.siteKind} onChange={event => setForm(current => ({ ...current, siteKind: event.target.value }))} disabled={busy}>
                {SITE_KINDS.map(kind => <option key={kind} value={kind}>{kind}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="facility-site-parent">Parent site</label>
              <select id="facility-site-parent" value={form.parentSiteId} onChange={event => setForm(current => ({ ...current, parentSiteId: event.target.value }))} disabled={busy}>
                <option value="">No parent site</option>
                {sites.filter(site => site.id !== editingSiteId).map(site => (
                  <option key={site.id} value={site.id}>{site.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="facility-site-time-zone">Time zone</label>
              <input id="facility-site-time-zone" value={form.timeZoneId} maxLength={100} placeholder="Asia/Kolkata" onChange={event => setForm(current => ({ ...current, timeZoneId: event.target.value }))} disabled={busy} />
            </div>
            <label className="facility-checkbox">
              <input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} disabled={busy} />
              Site is active
            </label>
            <div className="facility-form-actions">
              <button type="submit" disabled={busy || !form.name.trim()}>{busy ? "Saving…" : editingSiteId ? "Save site" : "Create site"}</button>
              {editingSiteId && <button type="button" className="clinical-secondary" onClick={resetForm} disabled={busy}>Cancel edit</button>}
            </div>
          </form>
          <p className="facility-sites-guardrail">Sites are retained in this increment. Deletion, patient sharing, clinical access and parent/child permission inheritance are not available here.</p>
        </div>
      )}

      {canWrite && sites.length > 0 && careFacilities.length > 0 && (
        <div className="facility-sites-editor">
          <h4>Associate an operating facility</h4>
          <p>Select an existing CareFacility and a physical site. Making the new association primary will preserve the former link but mark it non-primary.</p>
          <form className="facility-sites-form" onSubmit={submitAssociation}>
            <div>
              <label htmlFor="facility-site-association-site">Physical site</label>
              <select id="facility-site-association-site" value={associationSiteId} onChange={event => setAssociationSiteId(event.target.value)} disabled={busy}>
                {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="facility-site-association-facility">Operating facility</label>
              <select id="facility-site-association-facility" value={associationCareFacilityId} onChange={event => setAssociationCareFacilityId(event.target.value)} disabled={busy}>
                {careFacilities.map(facility => <option key={facility.id} value={facility.id}>{facility.name} · {facility.kind}</option>)}
              </select>
            </div>
            <label className="facility-checkbox">
              <input type="checkbox" checked={associationIsPrimary} onChange={event => setAssociationIsPrimary(event.target.checked)} disabled={busy} />
              Make this the primary site
            </label>
            <div className="facility-form-actions">
              <button type="submit" disabled={busy || !associationSiteId || !associationCareFacilityId}>Save association</button>
            </div>
            {selectedAssociation && (
              <small>
                Current selection: {selectedAssociation.isPrimary ? "already primary at this site" : "not currently primary at this site"}.
              </small>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
