import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  approveProcurementRequisition,
  cancelProcurementRequisition,
  createProcurementRequisition,
  listProcurementRequisitions,
  rejectProcurementRequisition,
  submitProcurementRequisition,
  type ProcurementRequisition,
  type ProcurementRequisitionCreateInput
} from "../../api/heapcare";
import { ProcurementCompleteTabs, type ProcurementTab } from "./ProcurementCompleteTabs";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalName: string;
  canRead: boolean;
  canManage: boolean;
  permissions?: string[];
  isActive: boolean;
  onBusyChange?: (busy: boolean) => void;
}

interface DraftLine {
  description: string;
  quantity: string;
  unit: string;
}

const emptyLine = (): DraftLine => ({ description: "", quantity: "", unit: "" });

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The requisition request could not be completed. Try again.";
}

export function ProcurementRequisitionWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, hospitalName, canRead, canManage, permissions = [], isActive, onBusyChange
}: Props) {
  const [activeTab, setActiveTab] = useState<ProcurementTab>("requisitions");
  const canApproveRequisition = permissions.includes("procurement.requisition.approve");
  const hasExtendedProcurement = permissions.some(p =>
    p.startsWith("procurement.quotation.") ||
    p.startsWith("procurement.purchase_order.") ||
    p.startsWith("procurement.grn.") ||
    p.startsWith("inventory.stock.")
  );
  const [items, setItems] = useState<ProcurementRequisition[]>([]);
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [justification, setJustification] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const requestId = useRef(0);

  const refresh = useCallback(async (nextPage = 1, nextStatus = status) => {
    if (!canRead || !isActive) return;
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadError("");
    try {
      const result = await listProcurementRequisitions(
        baseUrl, accessToken, tenantId, hospitalId, nextStatus, nextPage, 25
      );
      if (currentRequest !== requestId.current) return;
      setItems(result.items);
      setPage(result.page);
      setTotalPages(result.totalPages);
      setTotalCount(result.totalCount);
      setHasLoaded(true);
    } catch (error) {
      if (currentRequest !== requestId.current) return;
      setItems([]);
      setTotalPages(0);
      setTotalCount(0);
      setLoadError(errorMessage(error));
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [accessToken, baseUrl, canRead, hospitalId, isActive, status, tenantId]);

  useEffect(() => {
    requestId.current += 1;
    setItems([]);
    setPage(1);
    setTotalPages(0);
    setTotalCount(0);
    setHasLoaded(false);
    setLoadError("");
    setNotice("");
    setCancelId(null);
    if (canRead && isActive) void refresh(1, status);
    return () => { requestId.current += 1; };
  }, [hospitalId, tenantId, canRead, isActive, refresh, status]);

  function openForm() {
    if (!canManage || saving) return;
    setTitle("");
    setJustification("");
    setLines([emptyLine()]);
    setSaveError("");
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;
    setFormOpen(false);
    setSaveError("");
  }

  function updateLine(index: number, field: keyof DraftLine, value: string) {
    setLines(current => current.map((line, lineIndex) =>
      lineIndex === index ? { ...line, [field]: value } : line));
  }

  async function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || saving) return;
    const input: ProcurementRequisitionCreateInput = {
      title: title.trim(),
      justification: justification.trim() || null,
      lines: lines.map(line => ({
        description: line.description.trim(),
        quantity: Number(line.quantity),
        unit: line.unit.trim()
      }))
    };
    if (!input.title || input.lines.some(line => !line.description || !line.unit || !Number.isFinite(line.quantity) || line.quantity <= 0)) {
      setSaveError("Enter a title and a positive quantity, description and unit for every line.");
      return;
    }
    setSaving(true);
    onBusyChange?.(true);
    setSaveError("");
    try {
      await createProcurementRequisition(baseUrl, accessToken, tenantId, hospitalId, input);
      setFormOpen(false);
      setNotice("Requisition draft created.");
      if (canRead) await refresh(1, status);
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  async function submitDraft(requisition: ProcurementRequisition) {
    if (!canManage || saving || requisition.status !== "Draft") return;
    setSaving(true);
    onBusyChange?.(true);
    setNotice("");
    try {
      await submitProcurementRequisition(baseUrl, accessToken, tenantId, hospitalId, requisition.id);
      setNotice(`${requisition.requisitionNumber} submitted for the next approved procurement step.`);
      if (canRead) await refresh(page, status);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  async function cancelDraft(event: FormEvent<HTMLFormElement>, requisition: ProcurementRequisition) {
    event.preventDefault();
    if (!canManage || saving || !cancelReason.trim() || requisition.status !== "Draft") return;
    setSaving(true);
    onBusyChange?.(true);
    setNotice("");
    try {
      await cancelProcurementRequisition(baseUrl, accessToken, tenantId, hospitalId, requisition.id, { reason: cancelReason.trim() });
      setCancelId(null);
      setCancelReason("");
      setNotice(`${requisition.requisitionNumber} cancelled.`);
      if (canRead) await refresh(page, status);
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  return (
    <section className="section procurement-requisition-section" id="procurement-requisitions" aria-labelledby="procurement-requisitions-title">
      <div className="section-heading">
        <div>
          <label>PROCUREMENT</label>
          <h2 id="procurement-requisitions-title">Requisition drafts</h2>
          <p className="helper-text">Hospital-scoped requests for {hospitalName}. Quotations, purchase orders, receiving, payments and stock are separate controlled steps.</p>
        </div>
        {canManage && <button type="button" onClick={openForm} disabled={saving || !isActive}>New requisition</button>}
      </div>

      {hasExtendedProcurement && (
        <div className="tab-strip" role="tablist" aria-label="Procurement and inventory sections">
          {(canRead || canManage || canApproveRequisition) && (
            <button type="button" role="tab" aria-selected={activeTab === "requisitions"} className={activeTab === "requisitions" ? "selected" : undefined} onClick={() => setActiveTab("requisitions")}>Requisitions</button>
          )}
          {permissions.some(p => p.startsWith("procurement.quotation.")) && (
            <button type="button" role="tab" aria-selected={activeTab === "quotations"} className={activeTab === "quotations" ? "selected" : undefined} onClick={() => setActiveTab("quotations")}>Quotations</button>
          )}
          {permissions.some(p => p.startsWith("procurement.purchase_order.")) && (
            <button type="button" role="tab" aria-selected={activeTab === "purchase-orders"} className={activeTab === "purchase-orders" ? "selected" : undefined} onClick={() => setActiveTab("purchase-orders")}>Purchase Orders</button>
          )}
          {permissions.some(p => p.startsWith("procurement.grn.")) && (
            <button type="button" role="tab" aria-selected={activeTab === "grn"} className={activeTab === "grn" ? "selected" : undefined} onClick={() => setActiveTab("grn")}>Goods Receipt</button>
          )}
          {permissions.some(p => p.startsWith("inventory.stock.")) && (
            <button type="button" role="tab" aria-selected={activeTab === "inventory"} className={activeTab === "inventory" ? "selected" : undefined} onClick={() => setActiveTab("inventory")}>Store Inventory</button>
          )}
        </div>
      )}

      {notice && <p className="registration-success" role="status">{notice}</p>}

      {activeTab !== "requisitions" && hasExtendedProcurement && (
        <ProcurementCompleteTabs
          activeTab={activeTab}
          baseUrl={baseUrl}
          accessToken={accessToken}
          tenantId={tenantId}
          hospitalId={hospitalId}
          permissions={permissions}
          isActive={isActive}
        />
      )}

      {activeTab === "requisitions" && formOpen && canManage && (
        <form className="search-panel procurement-requisition-form" onSubmit={saveDraft}>
          <div className="procurement-requisition-grid">
            <div><label htmlFor="requisition-title">Title *</label><input id="requisition-title" value={title} maxLength={200} onChange={event => setTitle(event.target.value)} disabled={saving} /></div>
            <div><label htmlFor="requisition-justification">Justification</label><textarea id="requisition-justification" value={justification} maxLength={1000} onChange={event => setJustification(event.target.value)} disabled={saving} /></div>
          </div>
          <div className="procurement-requisition-lines">
            <strong>Requested items</strong>
            {lines.map((line, index) => (
              <div className="procurement-requisition-line" key={index}>
                <input aria-label={`Line ${index + 1} description`} placeholder="Description" maxLength={300} value={line.description} onChange={event => updateLine(index, "description", event.target.value)} disabled={saving} />
                <input aria-label={`Line ${index + 1} quantity`} type="number" min="0.001" step="0.001" placeholder="Quantity" value={line.quantity} onChange={event => updateLine(index, "quantity", event.target.value)} disabled={saving} />
                <input aria-label={`Line ${index + 1} unit`} placeholder="Unit" maxLength={40} value={line.unit} onChange={event => updateLine(index, "unit", event.target.value)} disabled={saving} />
                {lines.length > 1 && <button type="button" className="secondary-action" onClick={() => setLines(current => current.filter((_, lineIndex) => lineIndex !== index))} disabled={saving}>Remove</button>}
              </div>
            ))}
            {lines.length < 50 && <button type="button" className="secondary-action" onClick={() => setLines(current => [...current, emptyLine()])} disabled={saving}>Add line</button>}
          </div>
          {saveError && <p className="inline-error" role="alert">{saveError}</p>}
          <div className="registration-actions"><button type="submit" disabled={saving}>{saving ? "Saving…" : "Save draft"}</button><button type="button" className="secondary-action" onClick={closeForm} disabled={saving}>Cancel</button></div>
        </form>
      )}

      {activeTab === "requisitions" && canRead && (
        <div className="search-panel procurement-requisition-list">
          <div className="procurement-requisition-filter"><div><label htmlFor="requisition-status">Status</label><select id="requisition-status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }} disabled={loading}><option value="">All statuses</option><option value="Draft">Draft</option><option value="PendingApproval">Pending approval</option><option value="Approved">Approved</option><option value="Rejected">Rejected</option><option value="Cancelled">Cancelled</option></select></div><button type="button" onClick={() => void refresh(1, status)} disabled={loading}>{loading ? "Loading…" : "Refresh"}</button></div>
          {loadError && <p className="inline-error" role="alert">{loadError}</p>}
          {hasLoaded && !loadError && <p className="result-count" role="status">{totalCount} requisition{totalCount === 1 ? "" : "s"} · page {page} of {Math.max(totalPages, 1)}</p>}
          {hasLoaded && !loadError && items.length === 0 && !loading && <p className="inline-status" role="status">No requisitions match this hospital and status.</p>}
          {items.length > 0 && <div className="procurement-requisition-table-wrap"><table className="procurement-requisition-table"><thead><tr><th scope="col">Number</th><th scope="col">Title</th><th scope="col">Items</th><th scope="col">Status</th>{(canManage || canApproveRequisition) && <th scope="col">Actions</th>}</tr></thead><tbody>{items.map(requisition => <tr key={requisition.id}><td data-label="Number">{requisition.requisitionNumber}</td><td data-label="Title"><strong>{requisition.title}</strong>{requisition.justification && <small>{requisition.justification}</small>}</td><td data-label="Items">{requisition.lines.map(line => `${line.description} (${line.quantity} ${line.unit})`).join(", ")}</td><td data-label="Status"><span className={requisition.status === "Approved" || requisition.status === "Submitted" ? "status-pill status-active" : "status-pill"}>{requisition.status}</span></td>{(canManage || canApproveRequisition) && <td data-label="Actions">{requisition.status === "Draft" && canManage && <div className="procurement-requisition-actions"><button type="button" onClick={() => void submitDraft(requisition)} disabled={saving}>Submit</button><button type="button" className="secondary-action" onClick={() => { setCancelId(requisition.id); setCancelReason(""); }} disabled={saving}>Cancel</button>{cancelId === requisition.id && <form onSubmit={event => void cancelDraft(event, requisition)}><label htmlFor={`cancel-reason-${requisition.id}`}>Reason</label><input id={`cancel-reason-${requisition.id}`} value={cancelReason} maxLength={250} onChange={event => setCancelReason(event.target.value)} required /><button type="submit" disabled={saving || !cancelReason.trim()}>Confirm cancellation</button></form>}</div>}{requisition.status === "PendingApproval" && canApproveRequisition && <div className="procurement-requisition-actions"><button type="button" disabled={saving} onClick={() => void approveProcurementRequisition(baseUrl, accessToken, tenantId, hospitalId, requisition.id, "Approved").then(() => refresh(page, status), err => setNotice(errorMessage(err)))}>Approve</button><button type="button" className="secondary-action" disabled={saving} onClick={() => void rejectProcurementRequisition(baseUrl, accessToken, tenantId, hospitalId, requisition.id, "Rejected in review").then(() => refresh(page, status), err => setNotice(errorMessage(err)))}>Reject</button></div>}</td>}</tr>)}</tbody></table></div>}
          {totalPages > 1 && <div className="pagination"><button type="button" onClick={() => void refresh(page - 1, status)} disabled={loading || page <= 1}>Previous</button><span>Page {page} of {totalPages}</span><button type="button" onClick={() => void refresh(page + 1, status)} disabled={loading || page >= totalPages}>Next</button></div>}
        </div>
      )}
    </section>
  );
}
