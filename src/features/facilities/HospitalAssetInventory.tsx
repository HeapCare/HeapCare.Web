import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, createHospitalAsset, listHospitalAssets, updateHospitalAsset } from "../../api/heapcare";
import type { HospitalAsset, HospitalAssetInput } from "../../api/heapcare";

interface Props {
  baseUrl: string; accessToken: string; tenantId: string; hospitalId: string;
  hospitalName: string; canRead: boolean; canManage: boolean; onBusyChange: (busy: boolean) => void;
}
const PAGE_SIZE = 25;

function getMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 409)
    return "That asset tag is already used in this hospital. Refresh and review the existing record.";
  if (error instanceof ApiError) return error.message;
  return error instanceof Error ? error.message : "The asset request could not be completed. Try again.";
}

export function HospitalAssetInventory({
  baseUrl, accessToken, tenantId, hospitalId, hospitalName, canRead, canManage, onBusyChange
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
  const requestVersion = useRef(0);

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
    if (!canRead && !canManage) { setItems([]); setLoading(false); return; }
    setItems([]); setPage(1); setTotal(0); setQuery(""); setAppliedQuery(""); setOpen(false);
    void refresh("", false, 1);
    return () => { requestVersion.current++; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canRead, canManage]);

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
        <div><label>HOSPITAL ASSET REGISTER</label><h3 id="hospital-asset-title">Equipment and assets</h3><p>Record equipment identifiers and locations for {hospitalName}.</p></div>
        <div className="facility-site-registry-actions">
          <button type="button" className="clinical-secondary" onClick={() => void refresh()} disabled={loading || busy}>Refresh assets</button>
          {canManage && <button type="button" onClick={() => { resetForm(); setOpen(true); }} disabled={busy}>Register asset</button>}
        </div>
      </div>
      <p className="facility-site-registry-boundary">Inventory identity and location only. No depreciation, purchasing, maintenance work orders, calibration or clinical-device alert policy is included.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
      <form className="hospital-asset-search" onSubmit={search}>
        <div><label htmlFor="hospital-asset-query">Search tag, name, category or serial number</label><input id="hospital-asset-query" value={query} maxLength={120} onChange={event => setQuery(event.target.value)} disabled={busy} placeholder="e.g. CT-001"/></div>
        <button type="submit" disabled={loading || busy}>Search</button>
      </form>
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
      {loading ? <p className="inline-status" role="status">Loading hospital assets…</p>
        : items.length === 0 ? <p className="inline-status">{canManage ? "No assets are registered for this hospital yet." : "No assets are available in this hospital inventory."}</p>
        : <div className="hospital-asset-grid">{items.map(asset => <article className="facility-site-card" key={asset.id}>
          <div className="facility-site-card-heading"><div><h4>{asset.name}</h4><p>{asset.assetTag} · {asset.category}</p></div><span className={asset.isActive ? "facility-site-state-active" : "facility-site-state-inactive"}>{asset.isActive ? "Active" : "Inactive"}</span></div>
          <div className="hospital-asset-card-details">
            {(asset.manufacturer || asset.model) && <span>{[asset.manufacturer, asset.model].filter(Boolean).join(" · ")}</span>}
            {asset.serialNumber && <span>Serial · {asset.serialNumber}</span>}
            {asset.location && <span>Location · {asset.location}</span>}
            {asset.acquiredOn && <span>Acquired · {asset.acquiredOn}</span>}
          </div>
          {canManage && <div className="facility-site-card-actions"><button type="button" className="clinical-secondary" onClick={() => startEdit(asset)} disabled={busy}>Edit asset</button></div>}
        </article>)}</div>}
      {items.length < total && <div className="hospital-asset-load-more" aria-live="polite"><small>Showing {items.length} of {total} assets</small><button type="button" className="clinical-secondary" disabled={loadingMore || loading || busy} onClick={() => void refresh(appliedQuery, true, page + 1)}>{loadingMore ? "Loading…" : "Load more assets"}</button></div>}
    </section>
  );
}
