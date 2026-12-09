import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  createFacilitySite,
  linkCareFacilityToSite,
  listFacilitySites,
  updateFacilitySite
} from "../../api/heapcare";
import type { CareFacilitySiteAssociation, FacilitySite, FacilitySiteInput, FacilitySiteKind } from "../../api/heapcare";

const SITE_PAGE_SIZE = 100;
const SITE_KINDS: FacilitySiteKind[] = ["Hospital", "Campus", "Branch", "Clinic"];

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  canWrite: boolean;
  onBusyChange: (busy: boolean) => void;
}

function appendUniqueById(current: FacilitySite[], incoming: FacilitySite[]): FacilitySite[] {
  const values = new Map(current.map(site => [site.id, site]));
  for (const site of incoming) values.set(site.id, site);
  return [...values.values()];
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return "This site conflicts with an existing code, parent relationship or protected primary-site rule. Review the registry and try again.";
    if (error.status === 403) return "Your active Tenant-scoped facility assignment does not allow this site-registry operation.";
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "The site-registry request could not be completed. Try again.";
}

export function FacilitySiteRegistry({ baseUrl, accessToken, tenantId, canWrite, onBusyChange }: Props) {
  const [sites, setSites] = useState<FacilitySite[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [siteKind, setSiteKind] = useState<FacilitySiteKind>("Branch");
  const [parentSiteId, setParentSiteId] = useState("");
  const [timeZoneId, setTimeZoneId] = useState("Asia/Kolkata");
  const [isActive, setIsActive] = useState(true);
  const [selectedCareFacilityBySite, setSelectedCareFacilityBySite] = useState<Record<string, string>>({});
  const requestVersion = useRef(0);

  const careFacilities = useMemo(() => {
    const unique = new Map<string, CareFacilitySiteAssociation>();
    for (const site of sites) {
      for (const association of site.careFacilities) {
        if (!unique.has(association.careFacilityId)) unique.set(association.careFacilityId, association);
      }
    }
    return [...unique.values()].sort((left, right) =>
      left.careFacilityName.localeCompare(right.careFacilityName)
    );
  }, [sites]);

  const siteById = useMemo(() => new Map(sites.map(site => [site.id, site])), [sites]);
  const editingSite = editingId ? siteById.get(editingId) : undefined;
  const editingSiteIsPrimary = !!editingSite?.careFacilities.some(link => link.isPrimary);
  const hasMore = sites.length < totalCount;

  async function refreshSites() {
    const version = ++requestVersion.current;
    const result = await listFacilitySites(baseUrl, accessToken, tenantId, 1, SITE_PAGE_SIZE);
    if (requestVersion.current !== version) return;
    setSites(result.items);
    setPage(result.page);
    setTotalCount(result.totalCount);
  }

  useEffect(() => {
    let active = true;
    const version = ++requestVersion.current;
    setSites([]);
    setPage(1);
    setTotalCount(0);
    setLoading(true);
    setLoadingMore(false);
    setError("");
    setSuccess("");
    setFormOpen(false);
    setEditingId("");
    listFacilitySites(baseUrl, accessToken, tenantId, 1, SITE_PAGE_SIZE)
      .then(result => {
        if (!active || requestVersion.current !== version) return;
        setSites(result.items);
        setPage(result.page);
        setTotalCount(result.totalCount);
      })
      .catch(cause => {
        if (active && requestVersion.current === version) {
          setSites([]);
          setTotalCount(0);
          setError(getErrorMessage(cause));
        }
      })
      .finally(() => {
        if (active && requestVersion.current === version) setLoading(false);
      });
    return () => {
      active = false;
      if (requestVersion.current === version) requestVersion.current++;
    };
  }, [baseUrl, accessToken, tenantId]);

  function startCreate() {
    setEditingId("");
    setName("");
    setCode("");
    setSiteKind("Branch");
    setParentSiteId("");
    setTimeZoneId("Asia/Kolkata");
    setIsActive(true);
    setError("");
    setSuccess("");
    setFormOpen(true);
  }

  function startEdit(site: FacilitySite) {
    setEditingId(site.id);
    setName(site.name);
    setCode(site.code ?? "");
    setSiteKind(site.siteKind);
    setParentSiteId(site.parentSiteId ?? "");
    setTimeZoneId(site.timeZoneId ?? "");
    setIsActive(site.isActive);
    setError("");
    setSuccess("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId("");
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const version = requestVersion.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    setError("");
    try {
      const result = await listFacilitySites(baseUrl, accessToken, tenantId, nextPage, SITE_PAGE_SIZE);
      if (version !== requestVersion.current) return;
      setSites(current => appendUniqueById(current, result.items));
      setPage(result.page);
      setTotalCount(result.totalCount);
    } catch (cause) {
      if (version === requestVersion.current) setError(getErrorMessage(cause));
    } finally {
      if (version === requestVersion.current) setLoadingMore(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !name.trim() || busy) return;
    const input: FacilitySiteInput = {
      name: name.trim(),
      code: code.trim() || null,
      siteKind,
      parentSiteId: parentSiteId || null,
      timeZoneId: timeZoneId.trim() || null,
      isActive
    };
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      if (editingId) {
        await updateFacilitySite(baseUrl, accessToken, tenantId, editingId, input);
        setSuccess("Physical site updated.");
      } else {
        await createFacilitySite(baseUrl, accessToken, tenantId, input);
        setSuccess("Physical site created.");
      }
      closeForm();
      try {
        await refreshSites();
      } catch {
        setError("The site was saved, but the list could not be refreshed. Use Refresh sites to reload the registry.");
      }
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }


  async function addAssociation(site: FacilitySite, careFacilityId: string) {
    if (!canWrite || !site.isActive || !careFacilityId || busy) return;
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      const association = await linkCareFacilityToSite(
        baseUrl, accessToken, tenantId, site.id, careFacilityId
      );
      if (association.isPrimary) {
        throw new Error("The API returned a primary association for an additional location.");
      }
      setSelectedCareFacilityBySite(current => ({ ...current, [site.id]: "" }));
      setSuccess("Operating facility linked as an additional, non-primary location.");
      try {
        await refreshSites();
      } catch {
        setError("The association was saved, but the site list could not be refreshed. Use Refresh sites to reload the registry.");
      }
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function refreshFromButton() {
    setLoading(true);
    setError("");
    try {
      await refreshSites();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="search-panel facility-site-registry" role="region" aria-labelledby="facility-site-registry-title">
      <div className="facility-site-registry-heading">
        <div>
          <label>TENANT ORGANIZATION</label>
          <h3 id="facility-site-registry-title">Physical sites</h3>
          <p>Manage hospitals, campuses, branches and physical clinic locations within this tenant.</p>
        </div>
        <div className="facility-site-registry-actions">
          <button type="button" className="clinical-secondary" onClick={refreshFromButton} disabled={loading || busy}>Refresh sites</button>
          {canWrite && <button type="button" onClick={startCreate} disabled={busy}>Add site</button>}
        </div>
      </div>
      <p className="facility-site-registry-boundary">
        Parent locations and operating-facility links describe where care is delivered. They do not grant patient, staff, clinical or billing access.
        This workspace does not delete sites or change a primary operating site.
      </p>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}

      {formOpen && <form className="facility-site-form" onSubmit={submit}>
        <div className="facility-site-form-heading">
          <h4>{editingId ? "Edit physical site" : "Add a physical site"}</h4>
          {editingSiteIsPrimary && <span>Primary compatibility site</span>}
        </div>
        <div className="facility-site-form-grid">
          <div>
            <label htmlFor="facility-site-name">Site name *</label>
            <input id="facility-site-name" value={name} maxLength={200} onChange={event => setName(event.target.value)} required disabled={busy}/>
          </div>
          <div>
            <label htmlFor="facility-site-code">Site code</label>
            <input id="facility-site-code" value={code} maxLength={50} onChange={event => setCode(event.target.value)} disabled={busy}/>
          </div>
          <div>
            <label htmlFor="facility-site-kind">Site type</label>
            <select id="facility-site-kind" value={siteKind} onChange={event => setSiteKind(event.target.value as FacilitySiteKind)} disabled={busy || editingSiteIsPrimary}>
              {SITE_KINDS.map(kind => <option key={kind} value={kind}>{kind}</option>)}
            </select>
            {editingSiteIsPrimary && <small>The Hospital type is retained for this primary compatibility site.</small>}
          </div>
          <div>
            <label htmlFor="facility-site-parent">Parent site</label>
            <select id="facility-site-parent" value={parentSiteId} onChange={event => setParentSiteId(event.target.value)} disabled={busy}>
              <option value="">No parent location</option>
              {sites.filter(site => site.id !== editingId).map(site => <option key={site.id} value={site.id}>{site.name} · {site.siteKind}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="facility-site-time-zone">Time zone</label>
            <input id="facility-site-time-zone" value={timeZoneId} maxLength={100} onChange={event => setTimeZoneId(event.target.value)} placeholder="Asia/Kolkata" disabled={busy}/>
          </div>
          <div className="facility-site-active-field">
            <label htmlFor="facility-site-active">Site is active</label>
            <input id="facility-site-active" type="checkbox" checked={isActive} onChange={event => setIsActive(event.target.checked)} disabled={busy || (editingSiteIsPrimary && isActive)}/>
            {editingSiteIsPrimary && <small>Primary sites remain active until a separate primary-site transition is supported.</small>}
          </div>
        </div>
        <p className="facility-site-form-note">A Clinic site type labels a physical location only. It does not create an operational Clinic or activate outpatient services.</p>
        <div className="facility-site-form-actions">
          <button type="submit" disabled={busy || !name.trim()}>{busy ? "Saving…" : editingId ? "Save site" : "Create site"}</button>
          <button type="button" className="clinical-secondary" onClick={closeForm} disabled={busy}>Cancel</button>
        </div>
      </form>}

      {loading
        ? <p className="inline-status" role="status">Loading physical sites…</p>
        : sites.length === 0
          ? <p className="inline-status">{canWrite ? "No physical sites are registered yet. Add the first site to record a campus, branch or service location." : "No physical sites are available in this tenant registry."}</p>
          : <div className="facility-site-list">
            {sites.map(site => {
              const parentName = site.parentSiteId ? siteById.get(site.parentSiteId)?.name ?? "Parent site" : "Top-level location";
              const hasPrimary = site.careFacilities.some(link => link.isPrimary);
              const alreadyLinked = new Set(site.careFacilities.map(link => link.careFacilityId));
              const availableFacilities = careFacilities.filter(link => !alreadyLinked.has(link.careFacilityId));
              return <article className="facility-site-card" key={site.id}>
                <div className="facility-site-card-heading">
                  <div>
                    <h4>{site.name}</h4>
                    <p>{site.code || "No site code"} · {site.siteKind}</p>
                  </div>
                  <span className={site.isActive ? "facility-site-state-active" : "facility-site-state-inactive"}>{site.isActive ? "Active" : "Inactive"}</span>
                </div>
                <p className="facility-site-parent">Parent: {parentName}</p>
                {site.timeZoneId && <p className="facility-site-parent">Time zone: {site.timeZoneId}</p>}
                {site.careFacilities.length > 0 && <div className="facility-site-associations">
                  <strong>Operating facilities</strong>
                  {site.careFacilities.map(link => <span key={link.id}>
                    {link.careFacilityName} · {link.careFacilityKind} · {link.isPrimary ? "Primary site" : "Additional location"}
                  </span>)}
                </div>}
                {canWrite && <div className="facility-site-card-actions">
                  <button type="button" className="clinical-secondary" onClick={() => startEdit(site)} disabled={busy}>Edit location</button>
                  {hasPrimary && <small>Primary location protections apply.</small>}
                </div>}
                {canWrite && site.isActive && availableFacilities.length > 0 && (
                  <div className="facility-site-link-form">
                    <label htmlFor={`facility-site-operating-link-${site.id}`}>Add an existing operating facility to this location</label>
                    <select
                      id={`facility-site-operating-link-${site.id}`}
                      value={selectedCareFacilityBySite[site.id] ?? ""}
                      disabled={busy}
                      onChange={event => setSelectedCareFacilityBySite(current => ({
                        ...current,
                        [site.id]: event.target.value
                      }))}
                    >
                      <option value="">Select operating facility</option>
                      {availableFacilities.map(item => (
                        <option key={item.careFacilityId} value={item.careFacilityId}>
                          {item.careFacilityName} · {item.careFacilityKind}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void addAssociation(site, selectedCareFacilityBySite[site.id] ?? "")}
                      disabled={busy || !(selectedCareFacilityBySite[site.id] ?? "")}
                    >
                      Add association
                    </button>
                    <small>New associations remain non-primary. The current primary operating location is unchanged.</small>
                  </div>
                )}
              </article>;
            })}
          </div>}

      {hasMore && !loading && <div className="facility-load-more">
        <span>Showing {sites.length} of {totalCount} physical sites.</span>
        <button type="button" className="clinical-secondary" onClick={loadMore} disabled={loadingMore || busy}>
          {loadingMore ? "Loading…" : "Load more sites"}
        </button>
      </div>}
    </section>
  );
}
