import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError, createHospitalAsset, createHospitalAssetServiceRecord, listHospitalAssets,
  listHospitalAssetServiceDue, listHospitalAssetServiceRecords, updateHospitalAsset
} from "../../api/heapcare";
import type {
  HospitalAsset, HospitalAssetInput, HospitalAssetServiceDue, HospitalAssetServiceRecord,
  HospitalAssetServiceRecordInput
} from "../../api/heapcare";

interface Props {
  baseUrl: string; accessToken: string; tenantId: string; hospitalId: string;
  hospitalName: string; canRead: boolean; canManage: boolean;
  canReadServiceHistory?: boolean; canRecordServiceHistory?: boolean;
  onBusyChange: (busy: boolean) => void;
}
const PAGE_SIZE = 25;

function getMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409)
    return "That asset tag is already used in this hospital. Refresh and review the existing record.";
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "The asset request could not be completed. Try again.";
}

export function HospitalAssetInventory({
  baseUrl, accessToken, tenantId, hospitalId, hospitalName, canRead, canManage,
  canReadServiceHistory = false, canRecordServiceHistory = false, onBusyChange
}: Props) {
  const [items, setItems] = useState<HospitalAsset[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [tag, setTag] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [serial, setSerial] = useState("");
  const [date, setDate] = useState("");
  const [location, setLocation] = useState("");
  const [active, setActive] = useState(true);
  const [historyAssetId, setHistoryAssetId] = useState("");
  const [historyItems, setHistoryItems] = useState<HospitalAssetServiceRecord[]>([]);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyTotalPages, setHistoryTotalPages] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [dueOpen, setDueOpen] = useState(false);
  const [dueItems, setDueItems] = useState<HospitalAssetServiceDue[]>([]);
  const [duePage, setDuePage] = useState(1);
  const [dueTotal, setDueTotal] = useState(0);
  const [dueLoading, setDueLoading] = useState(false);
  const [dueLoadingMore, setDueLoadingMore] = useState(false);
  const [dueError, setDueError] = useState("");
  const [recordAssetId, setRecordAssetId] = useState("");
  const [activityType, setActivityType] = useState("Preventive maintenance");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [providerName, setProviderName] = useState("");
  const [performedOn, setPerformedOn] = useState("");
  const [nextDueOn, setNextDueOn] = useState("");
  const [serviceSummary, setServiceSummary] = useState("");
  const [serviceNotes, setServiceNotes] = useState("");
  const requestVersion = useRef(0);
  const historyRequestVersion = useRef(0);
  const historyLoadMoreLock = useRef(false);
  const dueRequestVersion = useRef(0);

  async function refresh(searchTerm = appliedQuery, append = false, nextPage = 1) {
    const version = ++requestVersion.current;
    append ? setLoadingMore(true) : setLoading(true);
    setError("");
    try {
      const result = await listHospitalAssets(baseUrl, accessToken, tenantId, hospitalId, searchTerm, nextPage, PAGE_SIZE);
      if (version !== requestVersion.current) return;
      setItems(current => append ? [...current, ...result.items.filter(x => !current.some(y => y.id === x.id))] : result.items);
      setPage(result.page);
      setTotal(result.totalCount);
    } catch (cause) {
      if (version === requestVersion.current) setError(getMessage(cause));
    } finally {
      if (version === requestVersion.current) { setLoading(false); setLoadingMore(false); }
    }
  }

  useEffect(() => {
    if (!canReadServiceHistory) {
      dueRequestVersion.current++;
      setDueOpen(false); setDueItems([]); setDuePage(1); setDueTotal(0);
      setDueError(""); setDueLoading(false); setDueLoadingMore(false);
    }
    if (!canRead && !canManage) {
      setItems([]); setLoading(false);
      return () => { dueRequestVersion.current++; };
    }
    setItems([]); setPage(1); setTotal(0); setQuery(""); setAppliedQuery(""); setOpen(false);
    historyRequestVersion.current++;
    dueRequestVersion.current++;
    historyLoadMoreLock.current = false;
    setHistoryAssetId(""); setHistoryItems([]); setHistoryPage(1); setHistoryTotal(0); setHistoryTotalPages(0);
    setRecordAssetId(""); setHistoryError(""); setHistoryLoading(false); setHistoryLoadingMore(false);
    setDueOpen(false); setDueItems([]); setDuePage(1); setDueTotal(0); setDueError(""); setDueLoading(false); setDueLoadingMore(false);
    void refresh("", false, 1);
    return () => { requestVersion.current++; historyRequestVersion.current++; dueRequestVersion.current++; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canRead, canManage, canReadServiceHistory]);

  function resetForm() {
    setOpen(false); setEditingId(""); setTag(""); setName(""); setCategory("");
    setManufacturer(""); setModel(""); setSerial(""); setDate(""); setLocation(""); setActive(true);
  }

  function startEdit(asset: HospitalAsset) {
    setEditingId(asset.id); setTag(asset.assetTag); setName(asset.name); setCategory(asset.category);
    setManufacturer(asset.manufacturer ?? ""); setModel(asset.model ?? ""); setSerial(asset.serialNumber ?? "");
    setDate(asset.acquiredOn ?? ""); setLocation(asset.location ?? ""); setActive(asset.isActive); setOpen(true);
    setError(""); setSuccess("");
  }
  async function refreshServiceDue(append = false, nextPage = 1) {
    if (!canReadServiceHistory) return;
    const version = ++dueRequestVersion.current;
    append ? setDueLoadingMore(true) : setDueLoading(true);
    setDueError("");
    try {
      const result = await listHospitalAssetServiceDue(
        baseUrl, accessToken, tenantId, hospitalId, nextPage, PAGE_SIZE
      );
      if (version !== dueRequestVersion.current) return;
      setDueItems(current => append
        ? [...current, ...result.items.filter(item => !current.some(existing => existing.assetId === item.assetId))]
        : result.items);
      setDuePage(result.page);
      setDueTotal(result.totalCount);
    } catch (cause) {
      if (version === dueRequestVersion.current) setDueError(getMessage(cause));
    } finally {
      if (version === dueRequestVersion.current) {
        setDueLoading(false);
        setDueLoadingMore(false);
      }
    }
  }

  async function toggleServiceDue() {
    if (!canReadServiceHistory || busy || dueLoading) return;
    if (dueOpen) {
      dueRequestVersion.current++;
      setDueOpen(false);
      setDueItems([]);
      setDueError("");
      return;
    }
    setDueOpen(true);
    setDueItems([]);
    setDuePage(1);
    setDueTotal(0);
    await refreshServiceDue(false, 1);
  }

  async function toggleServiceHistory(asset: HospitalAsset) {
    if (!canReadServiceHistory || busy || historyLoading || historyLoadingMore) return;
    if (historyAssetId === asset.id) {
      historyRequestVersion.current++;
      historyLoadMoreLock.current = false;
      setHistoryAssetId("");
      setHistoryItems([]);
      setHistoryPage(1);
      setHistoryTotal(0);
      setHistoryTotalPages(0);
      setHistoryError("");
      setHistoryLoadingMore(false);
      return;
    }
    const version = ++historyRequestVersion.current;
    historyLoadMoreLock.current = false;
    setHistoryAssetId(asset.id);
    setHistoryItems([]);
    setHistoryPage(1);
    setHistoryTotal(0);
    setHistoryTotalPages(0);
    setHistoryError("");
    setHistoryLoading(true);
    try {
      const result = await listHospitalAssetServiceRecords(
        baseUrl, accessToken, tenantId, hospitalId, asset.id, 1, PAGE_SIZE
      );
      if (version === historyRequestVersion.current) {
        setHistoryItems(result.items);
        setHistoryPage(result.page);
        setHistoryTotal(result.totalCount);
        setHistoryTotalPages(result.totalPages);
      }
    } catch (cause) {
      if (version === historyRequestVersion.current) setHistoryError(getMessage(cause));
    } finally {
      if (version === historyRequestVersion.current) setHistoryLoading(false);
    }
  }

  async function loadMoreServiceHistory(assetId: string) {
    if (!canReadServiceHistory || historyAssetId !== assetId || historyLoadMoreLock.current ||
        historyLoading || historyLoadingMore || historyPage >= historyTotalPages) return;
    const version = historyRequestVersion.current;
    historyLoadMoreLock.current = true;
    setHistoryLoadingMore(true);
    setHistoryError("");
    try {
      const result = await listHospitalAssetServiceRecords(
        baseUrl, accessToken, tenantId, hospitalId, assetId, historyPage + 1, PAGE_SIZE
      );
      if (version !== historyRequestVersion.current) return;
      setHistoryItems(current => {
        const seenIds = new Set(current.map(record => record.id));
        const additions = result.items.filter(record => {
          if (seenIds.has(record.id)) return false;
          seenIds.add(record.id);
          return true;
        });
        return [...current, ...additions];
      });
      setHistoryPage(result.page);
      setHistoryTotal(result.totalCount);
      setHistoryTotalPages(result.totalPages);
    } catch (cause) {
      if (version === historyRequestVersion.current) setHistoryError(getMessage(cause));
    } finally {
      historyLoadMoreLock.current = false;
      if (version === historyRequestVersion.current) setHistoryLoadingMore(false);
    }
  }

  function openServiceRecordForm(assetId: string) {
    setRecordAssetId(current => current === assetId ? "" : assetId);
    setActivityType("Preventive maintenance");
    setReferenceNumber("");
    setProviderName("");
    setPerformedOn("");
    setNextDueOn("");
    setServiceSummary("");
    setServiceNotes("");
    setHistoryError("");
  }

  async function submitServiceRecord(event: FormEvent<HTMLFormElement>, assetId: string) {
    event.preventDefault();
    if (!canRecordServiceHistory || busy || !activityType.trim() || !performedOn || !serviceSummary.trim()) return;
    const input: HospitalAssetServiceRecordInput = {
      activityType: activityType.trim(),
      referenceNumber: referenceNumber.trim() || null,
      providerName: providerName.trim() || null,
      performedOn,
      nextDueOn: nextDueOn || null,
      summary: serviceSummary.trim(),
      notes: serviceNotes.trim() || null
    };
    setBusy(true);
    onBusyChange(true);
    setHistoryError("");
    setSuccess("");
    try {
      await createHospitalAssetServiceRecord(baseUrl, accessToken, tenantId, hospitalId, assetId, input);
      setRecordAssetId("");
      setSuccess("Service activity added to the asset history.");
      if (canReadServiceHistory && historyAssetId === assetId) {
        const version = ++historyRequestVersion.current;
        historyLoadMoreLock.current = false;
        setHistoryLoading(true);
        setHistoryLoadingMore(false);
        try {
          const result = await listHospitalAssetServiceRecords(
            baseUrl, accessToken, tenantId, hospitalId, assetId, 1, PAGE_SIZE
          );
          if (version === historyRequestVersion.current) {
            setHistoryItems(result.items);
            setHistoryPage(result.page);
            setHistoryTotal(result.totalCount);
            setHistoryTotalPages(result.totalPages);
            setHistoryError("");
          }
        } finally {
          if (version === historyRequestVersion.current) setHistoryLoading(false);
        }
      }
      if (canReadServiceHistory && dueOpen) await refreshServiceDue(false, 1);
    } catch (cause) {
      setHistoryError(getMessage(cause));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }


  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || busy || !tag.trim() || !name.trim() || !category.trim()) return;
    const input: HospitalAssetInput = {
      assetTag: tag.trim(), name: name.trim(), category: category.trim(),
      manufacturer: manufacturer.trim() || null, model: model.trim() || null,
      serialNumber: serial.trim() || null, acquiredOn: date || null,
      location: location.trim() || null, isActive: active
    };
    setBusy(true); onBusyChange(true); setError(""); setSuccess("");
    try {
      if (editingId) {
        await updateHospitalAsset(baseUrl, accessToken, tenantId, hospitalId, editingId, input);
        setSuccess("Asset details updated.");
      } else {
        await createHospitalAsset(baseUrl, accessToken, tenantId, hospitalId, input);
        setSuccess("Asset registered in this hospital.");
      }
      resetForm();
      await refresh(appliedQuery, false, 1);
    } catch (cause) {
      setError(getMessage(cause));
    } finally {
      setBusy(false); onBusyChange(false);
    }
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    setAppliedQuery(value);
    setItems([]); setPage(1); setTotal(0);
    await refresh(value, false, 1);
  }

  return (
    <section className="search-panel hospital-asset-inventory" role="region" aria-labelledby="hospital-asset-title">
      <div className="facility-site-registry-heading">
        <div><label>{canRead || canManage ? "HOSPITAL ASSET REGISTER" : "ASSET SERVICE FOLLOW-UP"}</label><h3 id="hospital-asset-title">{canRead || canManage ? "Equipment and assets" : "Service follow-up"}</h3><p>{canManage ? `Manage equipment identifiers and locations for ${hospitalName}.` : canRead ? `View equipment identifiers and locations for ${hospitalName}.` : `View latest recorded service follow-up dates for ${hospitalName}.`}</p></div>
        <div className="facility-site-registry-actions">
          {(canRead || canManage) && <button type="button" className="clinical-secondary" onClick={() => void refresh()} disabled={loading || busy}>Refresh assets</button>}
          {canReadServiceHistory && <button type="button" className="clinical-secondary" onClick={() => void toggleServiceDue()} disabled={busy || dueLoading}>
            {dueOpen ? "Hide service due" : "View service due"}
          </button>}
          {canManage && <button type="button" onClick={() => { resetForm(); setOpen(true); }} disabled={busy}>Register asset</button>}
        </div>
      </div>
      <p className="facility-site-registry-boundary">Asset identity and location plus actor-attributed service-history entries. No depreciation, purchasing, calibration certification, device-safety state or clinical-device alert policy is included.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
      {(canRead || canManage) && <form className="hospital-asset-search" onSubmit={search}>
        <div><label htmlFor="hospital-asset-query">Search tag, name, category or serial number</label><input id="hospital-asset-query" value={query} maxLength={120} onChange={event => setQuery(event.target.value)} disabled={busy} placeholder="e.g. CT-001"/></div>
        <button type="submit" disabled={loading || busy}>Search</button>
      </form>}
      {dueOpen && canReadServiceHistory && <div className="hospital-asset-service-history" role="region" aria-labelledby="hospital-asset-service-due-title">
        <div className="facility-site-registry-heading">
          <div><h4 id="hospital-asset-service-due-title">Service follow-up worklist</h4>
            <p>Latest recorded service entry per asset with a next-due date. Dates are informational and do not certify maintenance, calibration or equipment safety.</p>
          </div>
          <button type="button" className="clinical-secondary" onClick={() => void refreshServiceDue(false, 1)} disabled={dueLoading || busy}>Refresh worklist</button>
        </div>
        {dueError && <p className="inline-error" role="alert">{dueError}</p>}
        {dueLoading ? <p className="inline-status" role="status">Loading service follow-up dates…</p>
          : dueError ? null : dueItems.length === 0 ? <p className="inline-status">No latest service entries have a recorded next-due date.</p>
          : <div className="hospital-asset-grid">{dueItems.map(item => <article className="facility-site-card" key={item.assetId}>
              <div className="facility-site-card-heading"><div><h4>{item.assetName}</h4><p>{item.assetTag} · {item.category}</p></div>
                <span className={item.isActive ? "facility-site-state-active" : "facility-site-state-inactive"}>{item.isActive ? "Active" : "Inactive"}</span>
              </div>
              <div className="hospital-asset-card-details">
                {item.location && <span>Location · {item.location}</span>}
                <strong>Next recorded due date · {item.nextDueOn}</strong>
                <span>Latest service · {item.performedOn} · {item.activityType}</span>
                <span>{item.summary}</span>
              </div>
            </article>)}</div>}
        {dueItems.length < dueTotal && <div className="hospital-asset-load-more" aria-live="polite">
          <small>Showing {dueItems.length} of {dueTotal} service entries</small>
          <button type="button" className="clinical-secondary" disabled={dueLoadingMore || dueLoading || busy} onClick={() => void refreshServiceDue(true, duePage + 1)}>{dueLoadingMore ? "Loading…" : "Load more service entries"}</button>
        </div>}
      </div>}
      {open && <form className="facility-site-form" onSubmit={submit}>
        <div className="facility-site-form-heading"><h4>{editingId ? "Edit asset record" : "Register a hospital asset"}</h4></div>
        <div className="hospital-asset-form-grid">
          <div><label htmlFor="asset-tag">Asset tag *</label><input id="asset-tag" value={tag} maxLength={64} onChange={e => setTag(e.target.value)} required disabled={busy}/></div>
          <div><label htmlFor="asset-name">Asset name *</label><input id="asset-name" value={name} maxLength={200} onChange={e => setName(e.target.value)} required disabled={busy}/></div>
          <div><label htmlFor="asset-category">Category *</label><input id="asset-category" value={category} maxLength={80} onChange={e => setCategory(e.target.value)} required disabled={busy}/></div>
          <div><label htmlFor="asset-manufacturer">Manufacturer</label><input id="asset-manufacturer" value={manufacturer} maxLength={120} onChange={e => setManufacturer(e.target.value)} disabled={busy}/></div>
          <div><label htmlFor="asset-model">Model</label><input id="asset-model" value={model} maxLength={120} onChange={e => setModel(e.target.value)} disabled={busy}/></div>
          <div><label htmlFor="asset-serial">Serial number</label><input id="asset-serial" value={serial} maxLength={120} onChange={e => setSerial(e.target.value)} disabled={busy}/></div>
          <div><label htmlFor="asset-date">Acquired date</label><input id="asset-date" type="date" value={date} onChange={e => setDate(e.target.value)} disabled={busy}/></div>
          <div><label htmlFor="asset-location">Location</label><input id="asset-location" value={location} maxLength={200} onChange={e => setLocation(e.target.value)} disabled={busy}/></div>
          <div className="hospital-asset-active-field"><label htmlFor="asset-active">Asset is active</label><input id="asset-active" type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} disabled={busy}/></div>
        </div>
        <div className="facility-site-form-actions">
          <button type="submit" disabled={busy || !tag.trim() || !name.trim() || !category.trim()}>{busy ? "Saving…" : editingId ? "Save asset" : "Create asset"}</button>
          <button type="button" className="clinical-secondary" onClick={resetForm} disabled={busy}>Cancel</button>
        </div>
      </form>}
      {(canRead || canManage) && (loading ? <p className="inline-status" role="status">Loading hospital assets…</p>
        : items.length === 0 ? <p className="inline-status">{canManage ? "No assets are registered for this hospital yet." : "No assets are available in this hospital inventory."}</p>
        : <div className="hospital-asset-grid">{items.map(asset => <article className="facility-site-card" key={asset.id}>
          <div className="facility-site-card-heading"><div><h4>{asset.name}</h4><p>{asset.assetTag} · {asset.category}</p></div><span className={asset.isActive ? "facility-site-state-active" : "facility-site-state-inactive"}>{asset.isActive ? "Active" : "Inactive"}</span></div>
          <div className="hospital-asset-card-details">
            {(asset.manufacturer || asset.model) && <span>{[asset.manufacturer, asset.model].filter(Boolean).join(" · ")}</span>}
            {asset.serialNumber && <span>Serial · {asset.serialNumber}</span>}
            {asset.location && <span>Location · {asset.location}</span>}
            {asset.acquiredOn && <span>Acquired · {asset.acquiredOn}</span>}
          </div>
          <div className="facility-site-card-actions">
            {canManage && <button type="button" className="clinical-secondary" onClick={() => startEdit(asset)} disabled={busy}>Edit asset</button>}
            {canReadServiceHistory && <button type="button" className="clinical-secondary" onClick={() => void toggleServiceHistory(asset)} disabled={busy || historyLoading || historyLoadingMore}>
              {historyAssetId === asset.id ? "Hide service history" : "View service history"}
            </button>}
            {canRecordServiceHistory && <button type="button" className="clinical-secondary" onClick={() => openServiceRecordForm(asset.id)} disabled={busy}>
              {recordAssetId === asset.id ? "Close service form" : "Record service activity"}
            </button>}
          </div>
          {historyAssetId === asset.id && canReadServiceHistory && <div className="hospital-asset-service-history">
            <h5>Service history</h5>
            {historyError && <p className="inline-error" role="alert">{historyError}</p>}
            {historyLoading && historyItems.length === 0 ? <p className="inline-status" role="status">Loading service history…</p>
              : historyItems.length === 0 ? <p className="inline-status">No service activities have been recorded for this asset.</p>
              : <>
                  <p className="helper-text" role="status" aria-live="polite" aria-atomic="true">
                    Showing {historyItems.length} of {historyTotal} service records
                  </p>
                  <ol>{historyItems.map(record => <li key={record.id}>
                    <strong>{record.activityType}</strong>
                    <span>{record.performedOn} · {record.providerName || "Provider not specified"}</span>
                    <p>{record.summary}</p>
                    {record.referenceNumber && <small>Reference · {record.referenceNumber}</small>}
                    {record.nextDueOn && <small>Next due · {record.nextDueOn}</small>}
                    {record.notes && <p>{record.notes}</p>}
                  </li>)}</ol>
                  {historyPage < historyTotalPages && <div className="hospital-asset-load-more" aria-live="polite">
                    <small>Page {historyPage} of {historyTotalPages}</small>
                    <button type="button" className="clinical-secondary"
                      onClick={() => void loadMoreServiceHistory(asset.id)}
                      disabled={historyLoadingMore || historyLoading || busy}>
                      {historyLoadingMore ? "Loading older records…" : "Load older service records"}
                    </button>
                  </div>}
                </>}
          </div>}
          {recordAssetId === asset.id && canRecordServiceHistory && <form className="facility-site-form hospital-asset-service-form" onSubmit={event => void submitServiceRecord(event, asset.id)}>
            <h5>Append service history</h5>
            <p className="facility-site-registry-boundary">Records a service activity only. It does not certify calibration, device safety or authorization to use equipment.</p>
            <div className="hospital-asset-form-grid">
              <div><label htmlFor={`asset-service-type-${asset.id}`}>Activity type *</label><input id={`asset-service-type-${asset.id}`} value={activityType} maxLength={80} onChange={e => setActivityType(e.target.value)} required disabled={busy}/></div>
              <div><label htmlFor={`asset-service-performed-${asset.id}`}>Performed on *</label><input id={`asset-service-performed-${asset.id}`} type="date" value={performedOn} onChange={e => setPerformedOn(e.target.value)} required disabled={busy}/></div>
              <div><label htmlFor={`asset-service-provider-${asset.id}`}>Provider</label><input id={`asset-service-provider-${asset.id}`} value={providerName} maxLength={160} onChange={e => setProviderName(e.target.value)} disabled={busy}/></div>
              <div><label htmlFor={`asset-service-reference-${asset.id}`}>Reference number</label><input id={`asset-service-reference-${asset.id}`} value={referenceNumber} maxLength={80} onChange={e => setReferenceNumber(e.target.value)} disabled={busy}/></div>
              <div><label htmlFor={`asset-service-next-${asset.id}`}>Next due date</label><input id={`asset-service-next-${asset.id}`} type="date" min={performedOn || undefined} value={nextDueOn} onChange={e => setNextDueOn(e.target.value)} disabled={busy}/></div>
              <div><label htmlFor={`asset-service-summary-${asset.id}`}>Summary *</label><input id={`asset-service-summary-${asset.id}`} value={serviceSummary} maxLength={500} onChange={e => setServiceSummary(e.target.value)} required disabled={busy}/></div>
              <div><label htmlFor={`asset-service-notes-${asset.id}`}>Notes</label><textarea id={`asset-service-notes-${asset.id}`} value={serviceNotes} maxLength={2000} onChange={e => setServiceNotes(e.target.value)} disabled={busy}/></div>
            </div>
            <div className="facility-site-form-actions">
              <button type="submit" disabled={busy || !activityType.trim() || !performedOn || !serviceSummary.trim()}>{busy ? "Saving…" : "Add to service history"}</button>
              <button type="button" className="clinical-secondary" onClick={() => setRecordAssetId("")} disabled={busy}>Cancel</button>
            </div>
          </form>}
        </article>)}</div>)}
      {(canRead || canManage) && items.length < total && <div className="hospital-asset-load-more" aria-live="polite"><small>Showing {items.length} of {total} assets</small><button type="button" className="clinical-secondary" disabled={loadingMore || loading || busy} onClick={() => void refresh(appliedQuery, true, page + 1)}>{loadingMore ? "Loading…" : "Load more assets"}</button></div>}
    </section>
  );
}
