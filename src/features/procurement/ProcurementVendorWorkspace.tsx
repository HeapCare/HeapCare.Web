import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  createHospitalVendor,
  listHospitalVendors,
  updateHospitalVendor,
  type HospitalVendor,
  type HospitalVendorInput
} from "../../api/heapcare";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalName: string;
  canRead: boolean;
  canManage: boolean;
  isActive: boolean;
  onBusyChange?: (busy: boolean) => void;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The vendor request could not be completed. Try again.";
}

const emptyInput = (): HospitalVendorInput => ({
  code: "",
  name: "",
  category: "",
  isActive: true
});

export function ProcurementVendorWorkspace({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  hospitalName,
  canRead,
  canManage,
  isActive,
  onBusyChange
}: Props) {
  const [items, setItems] = useState<HospitalVendor[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<HospitalVendorInput>(emptyInput);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async (nextPage = 1, nextQuery = appliedQuery) => {
    if (!canRead || !isActive) return;
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError("");
    try {
      const result = await listHospitalVendors(
        baseUrl, accessToken, tenantId, hospitalId, nextQuery, nextPage, pageSize
      );
      if (currentRequest !== requestId.current) return;
      setItems(result.items);
      setPage(result.page);
      setTotalCount(result.totalCount);
      setTotalPages(result.totalPages);
      setHasLoaded(true);
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setLoadError(errorMessage(error));
      setItems([]);
      setTotalCount(0);
      setTotalPages(0);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [baseUrl, accessToken, tenantId, hospitalId, canRead, isActive, appliedQuery, pageSize]);

  useEffect(() => {
    requestId.current += 1;
    setItems([]);
    setPage(1);
    setTotalCount(0);
    setTotalPages(0);
    setHasLoaded(false);
    setLoadError("");
    setNotice("");
    setForm(emptyInput());
    setEditingId(null);
    setFormOpen(false);
    if (canRead && isActive) void refresh(1, appliedQuery);
    return () => { requestId.current += 1; };
  }, [hospitalId, tenantId, canRead, isActive, refresh, appliedQuery]);

  function beginCreate() {
    if (!canManage || saving) return;
    setEditingId(null);
    setForm(emptyInput());
    setSaveError("");
    setNotice("");
    setFormOpen(true);
  }

  function beginEdit(vendor: HospitalVendor) {
    if (!canManage || saving) return;
    setEditingId(vendor.id);
    setForm({
      code: vendor.code,
      name: vendor.name,
      category: vendor.category,
      isActive: vendor.isActive
    });
    setSaveError("");
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setEditingId(null);
    setForm(emptyInput());
    setSaveError("");
  }

  async function saveVendor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || saving) return;
    const input: HospitalVendorInput = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      category: form.category.trim(),
      isActive: form.isActive
    };
    if (!input.code || !input.name || !input.category) {
      setSaveError("Enter a vendor code, name and category.");
      return;
    }
    setSaving(true);
    onBusyChange?.(true);
    setSaveError("");
    setNotice("");
    try {
      if (editingId) {
        await updateHospitalVendor(baseUrl, accessToken, tenantId, hospitalId, editingId, input);
        setNotice("Vendor details updated.");
      } else {
        await createHospitalVendor(baseUrl, accessToken, tenantId, hospitalId, input);
        setNotice("Vendor added to this hospital.");
      }
      setFormOpen(false);
      setEditingId(null);
      setForm(emptyInput());
      if (canRead) await refresh(1, appliedQuery);
      else setHasLoaded(false);
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  function applySearch() {
    if (!canRead || loading) return;
    const nextQuery = query.trim();
    if (nextQuery === appliedQuery) {
      void refresh(1, nextQuery);
      return;
    }
    setAppliedQuery(nextQuery);
    setPage(1);
  }

  return (
    <section className="section procurement-vendor-section" id="procurement-vendors" aria-labelledby="procurement-vendors-title">
      <div className="section-heading">
        <div>
          <label>PROCUREMENT</label>
          <h2 id="procurement-vendors-title">Vendor directory</h2>
          <p className="helper-text">
            Vendor master records for {hospitalName}. Purchase approvals, goods receipt and payments are managed separately.
          </p>
        </div>
        {canManage && (
          <button type="button" onClick={beginCreate} disabled={saving || !isActive}>
            Add vendor
          </button>
        )}
      </div>

      {notice && <p className="registration-success" role="status">{notice}</p>}

      {formOpen && canManage && (
        <form className="search-panel procurement-vendor-form" onSubmit={saveVendor}>
          <div className="workflow-step">
            <span>{editingId ? "02" : "01"}</span>
            <div>
              <strong>{editingId ? "Update vendor" : "Add a vendor"}</strong>
              <small>Only basic supplier master details are stored in this first increment.</small>
            </div>
          </div>
          <div className="procurement-vendor-grid">
            <div>
              <label htmlFor="vendor-code">Vendor code *</label>
              <input id="vendor-code" value={form.code} maxLength={64} onChange={event => setForm(current => ({ ...current, code: event.target.value }))} disabled={saving} required />
            </div>
            <div>
              <label htmlFor="vendor-name">Vendor name *</label>
              <input id="vendor-name" value={form.name} maxLength={200} onChange={event => setForm(current => ({ ...current, name: event.target.value }))} disabled={saving} required />
            </div>
            <div>
              <label htmlFor="vendor-category">Category *</label>
              <input id="vendor-category" value={form.category} maxLength={80} onChange={event => setForm(current => ({ ...current, category: event.target.value }))} disabled={saving} required />
            </div>
            <label className="procurement-vendor-active">
              <input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} disabled={saving} />
              Active vendor
            </label>
          </div>
          <p className="helper-text">Vendor codes are unique within this hospital. No payment, tax, contact or contract details are collected here.</p>
          {saveError && <p className="inline-error" role="alert">{saveError}</p>}
          <div className="registration-actions">
            <button type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save vendor" : "Add vendor"}</button>
            <button type="button" className="secondary-action" onClick={closeForm} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}

      {canRead && (
        <div className="search-panel procurement-vendor-list">
          <div className="procurement-vendor-search">
            <div>
              <label htmlFor="vendor-search">Search vendors</label>
              <input id="vendor-search" value={query} onChange={event => setQuery(event.target.value)} maxLength={200} placeholder="Code, name or category" disabled={loading} />
            </div>
            <button type="button" onClick={applySearch} disabled={loading}>{loading ? "Loading…" : "Search"}</button>
          </div>
          {loadError && <p className="inline-error" role="alert">{loadError}</p>}
          {hasLoaded && !loadError && <p className="result-count" role="status">{totalCount} vendor{totalCount === 1 ? "" : "s"} · page {page} of {Math.max(totalPages, 1)}</p>}
          {hasLoaded && !loadError && items.length === 0 && !loading && (
            <p className="inline-status" role="status">No vendors match this hospital and search. Add a vendor or change the search.</p>
          )}
          {!hasLoaded && !loading && !loadError && (
            <p className="inline-status" role="status">Load the vendor directory for the selected hospital.</p>
          )}
          {items.length > 0 && (
            <div className="procurement-vendor-table-wrap">
              <table className="procurement-vendor-table">
                <thead>
                  <tr><th scope="col">Vendor code</th><th scope="col">Vendor name</th><th scope="col">Category</th><th scope="col">Status</th>{canManage && <th scope="col">Actions</th>}</tr>
                </thead>
                <tbody>
                  {items.map(vendor => (
                    <tr key={vendor.id}>
                      <td data-label="Vendor code">{vendor.code}</td>
                      <td data-label="Vendor name">{vendor.name}</td>
                      <td data-label="Category">{vendor.category}</td>
                      <td data-label="Status"><span className={vendor.isActive ? "status-pill status-active" : "status-pill"}>{vendor.isActive ? "Active" : "Inactive"}</span></td>
                      {canManage && <td data-label="Actions"><button type="button" className="secondary-action" onClick={() => beginEdit(vendor)} disabled={saving}>Edit</button></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {totalPages > 1 && (
            <div className="pagination">
              <button type="button" onClick={() => void refresh(page - 1, appliedQuery)} disabled={loading || page <= 1}>Previous</button>
              <span>Page {page} of {totalPages}</span>
              <button type="button" onClick={() => void refresh(page + 1, appliedQuery)} disabled={loading || page >= totalPages}>Next</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
