import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  adjustStoreInventory,
  ApiError,
  approvePurchaseOrder,
  createGoodsReceipt,
  createProcurementQuotation,
  createPurchaseOrder,
  getInventoryValuationSummary,
  listGoodsReceipts,
  listInventoryStockLots,
  listProcurementQuotations,
  listPurchaseOrders,
  listStoreStockMovements,
  selectProcurementQuotationWinner,
  submitPurchaseOrder,
  transferStoreInventory,
  writeOffInventoryStock,
  type GoodsReceipt,
  type InventoryStockLot,
  type InventoryValuationSummary,
  type ProcurementQuotation,
  type PurchaseOrder,
  type StoreStockMovement
} from "../../api/heapcare";

export type ProcurementTab = "requisitions" | "quotations" | "purchase-orders" | "grn" | "inventory";

export interface ProcurementCompleteTabsProps {
  activeTab: Exclude<ProcurementTab, "requisitions">;
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
  isActive: boolean;
}

function getErr(err: unknown): string {
  return err instanceof ApiError || err instanceof Error ? err.message : "Procurement request failed.";
}

export function ProcurementCompleteTabs({
  activeTab,
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  permissions,
  isActive
}: ProcurementCompleteTabsProps) {
  const canManageQuotes = permissions.includes("procurement.quotation.manage");
  const canReadPo = permissions.includes("procurement.purchase_order.read");
  const canManagePo = permissions.includes("procurement.purchase_order.manage");
  const canApprovePo = permissions.includes("procurement.purchase_order.approve");
  const canReadGrn = permissions.includes("procurement.grn.read");
  const canManageGrn = permissions.includes("procurement.grn.manage");
  const canReadInv = permissions.includes("inventory.stock.read");
  const canManageInv = permissions.includes("inventory.stock.manage");

  const [quotations, setQuotations] = useState<ProcurementQuotation[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [grns, setGrns] = useState<GoodsReceipt[]>([]);
  const [lots, setLots] = useState<InventoryStockLot[]>([]);
  const [movements, setMovements] = useState<StoreStockMovement[]>([]);
  const [valuation, setValuation] = useState<InventoryValuationSummary | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Form states
  const [qReqId, setQReqId] = useState("");
  const [qVendorId, setQVendorId] = useState("");
  const [qValidUntil, setQValidUntil] = useState("");
  const [qLeadDays, setQLeadDays] = useState("3");
  const [qDesc, setQDesc] = useState("");
  const [qQty, setQQty] = useState("10");
  const [qRate, setQRate] = useState("100");

  const [poVendorId, setPoVendorId] = useState("");
  const [poDesc, setPoDesc] = useState("");
  const [poQty, setPoQty] = useState("10");
  const [poPrice, setPoPrice] = useState("100");

  const [grnPoId, setGrnPoId] = useState("");
  const [grnChallan, setGrnChallan] = useState("");
  const [grnStore, setGrnStore] = useState("CENTRAL");
  const [grnAcceptedQty, setGrnAcceptedQty] = useState("10");
  const [grnBatch, setGrnBatch] = useState("");

  const [transferTarget, setTransferTarget] = useState("ICU-SUB");
  const [transferQty, setTransferQty] = useState("1");

  const loadTab = useCallback(async () => {
    if (!isActive || !tenantId || !hospitalId || !accessToken) return;
    setError("");
    try {
      if (activeTab === "quotations" && permissions.includes("procurement.quotation.read")) {
        const page = await listProcurementQuotations(baseUrl, accessToken, tenantId, hospitalId);
        setQuotations(page.items);
      } else if (activeTab === "purchase-orders" && canReadPo) {
        const page = await listPurchaseOrders(baseUrl, accessToken, tenantId, hospitalId);
        setPurchaseOrders(page.items);
      } else if (activeTab === "grn" && canReadGrn) {
        const [grnPage, poPage] = await Promise.all([
          listGoodsReceipts(baseUrl, accessToken, tenantId, hospitalId),
          canReadPo ? listPurchaseOrders(baseUrl, accessToken, tenantId, hospitalId, "Approved") : Promise.resolve({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 })
        ]);
        setGrns(grnPage.items);
        if (canReadPo) {
          setPurchaseOrders(poPage.items);
          if (!grnPoId && poPage.items.length > 0) setGrnPoId(poPage.items[0].id);
        }
      } else if (activeTab === "inventory" && canReadInv) {
        const [lotPage, mvPage, val] = await Promise.all([
          listInventoryStockLots(baseUrl, accessToken, tenantId, hospitalId),
          listStoreStockMovements(baseUrl, accessToken, tenantId, hospitalId),
          getInventoryValuationSummary(baseUrl, accessToken, tenantId, hospitalId)
        ]);
        setLots(lotPage.items);
        setMovements(mvPage.items);
        setValuation(val);
      }
    } catch (loadError) {
      setError(getErr(loadError));
    }
  }, [accessToken, activeTab, baseUrl, canReadGrn, canReadInv, canReadPo, grnPoId, hospitalId, isActive, permissions, tenantId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  async function handleCreateQuotation(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const q = await createProcurementQuotation(baseUrl, accessToken, tenantId, hospitalId, {
        requisitionId: qReqId.trim(),
        vendorId: qVendorId.trim(),
        validUntilDate: qValidUntil,
        deliveryLeadDays: Number(qLeadDays) || 1,
        lines: [{ description: qDesc.trim(), quantity: Number(qQty), unit: "Unit", unitRate: Number(qRate), taxPercent: 0 }]
      });
      setNotice(`Created quotation ${q.quotationNumber}.`);
      await loadTab();
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePo(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const po = await createPurchaseOrder(baseUrl, accessToken, tenantId, hospitalId, {
        vendorId: poVendorId.trim(),
        lines: [{ description: poDesc.trim(), unit: "Unit", orderedQuantity: Number(poQty), unitPrice: Number(poPrice), taxPercent: 0 }]
      });
      setNotice(`Created purchase order ${po.purchaseOrderNumber}.`);
      await loadTab();
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGrn(e: FormEvent) {
    e.preventDefault();
    const po = purchaseOrders.find(x => x.id === grnPoId);
    const firstLine = po?.lines[0];
    if (!po || !firstLine) {
      setError("Select an approved purchase order with open lines.");
      return;
    }
    const qty = Number(grnAcceptedQty);
    setBusy(true);
    setError("");
    try {
      const grn = await createGoodsReceipt(baseUrl, accessToken, tenantId, hospitalId, {
        purchaseOrderId: po.id,
        targetStoreCode: grnStore.trim() || "CENTRAL",
        supplierInvoiceOrChallanNumber: grnChallan.trim(),
        inspectionStatus: "Passed",
        lines: [{
          purchaseOrderLineId: firstLine.id,
          receivedQuantity: qty,
          acceptedQuantity: qty,
          rejectedQuantity: 0,
          batchNumber: grnBatch.trim() || null
        }]
      });
      setNotice(`Recorded GRN ${grn.grnNumber} into ${grn.targetStoreCode}.`);
      await loadTab();
    } catch (err) {
      setError(getErr(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="procurement-complete-tab">
      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      {activeTab === "quotations" && (
        <div className="search-panel">
          <h3>Vendor Quotations &amp; Winner Selection</h3>
          {canManageQuotes && (
            <form onSubmit={e => void handleCreateQuotation(e)} className="procurement-requisition-grid">
              <input placeholder="Requisition UUID" value={qReqId} onChange={e => setQReqId(e.target.value)} required />
              <input placeholder="Vendor UUID" value={qVendorId} onChange={e => setQVendorId(e.target.value)} required />
              <input type="date" aria-label="Quote valid until" value={qValidUntil} onChange={e => setQValidUntil(e.target.value)} required />
              <input type="number" placeholder="Lead days" value={qLeadDays} onChange={e => setQLeadDays(e.target.value)} />
              <input placeholder="Item description" value={qDesc} onChange={e => setQDesc(e.target.value)} required />
              <input type="number" placeholder="Qty" value={qQty} onChange={e => setQQty(e.target.value)} required />
              <input type="number" placeholder="Rate" value={qRate} onChange={e => setQRate(e.target.value)} required />
              <button type="submit" disabled={busy}>Record quotation</button>
            </form>
          )}
          <ul>
            {quotations.map(q => (
              <li key={q.id}>
                <strong>{q.quotationNumber}</strong> · {q.vendorName} · Total {q.totalAmount} · Lead {q.deliveryLeadDays}d
                {q.isSelected ? " [Selected]" : canManageQuotes && (
                  <button type="button" className="secondary-action" onClick={() => void selectProcurementQuotationWinner(baseUrl, accessToken, tenantId, hospitalId, q.id, "Selected from procurement workspace").then(() => loadTab())}>
                    Select winner
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === "purchase-orders" && (
        <div className="search-panel">
          <h3>Purchase Orders &amp; Maker-Checker Approval</h3>
          {canManagePo && (
            <form onSubmit={e => void handleCreatePo(e)} className="procurement-requisition-grid">
              <input placeholder="Vendor UUID" value={poVendorId} onChange={e => setPoVendorId(e.target.value)} required />
              <input placeholder="Line description" value={poDesc} onChange={e => setPoDesc(e.target.value)} required />
              <input type="number" placeholder="Ordered qty" value={poQty} onChange={e => setPoQty(e.target.value)} required />
              <input type="number" placeholder="Unit price" value={poPrice} onChange={e => setPoPrice(e.target.value)} required />
              <button type="submit" disabled={busy}>Create PO draft</button>
            </form>
          )}
          <ul>
            {purchaseOrders.map(po => (
              <li key={po.id}>
                <strong>{po.purchaseOrderNumber}</strong> · {po.vendorName} · {po.status} · Total {po.totalAmount}
                {canManagePo && po.status === "Draft" && (
                  <button type="button" className="secondary-action" onClick={() => void submitPurchaseOrder(baseUrl, accessToken, tenantId, hospitalId, po.id).then(() => loadTab())}>
                    Submit PO
                  </button>
                )}
                {canApprovePo && po.status === "PendingApproval" && (
                  <button type="button" onClick={() => void approvePurchaseOrder(baseUrl, accessToken, tenantId, hospitalId, po.id, "Approved").then(() => loadTab(), err => setError(getErr(err)))}>
                    Approve PO
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === "grn" && (
        <div className="search-panel">
          <h3>Goods Receipt Notes &amp; Inspection</h3>
          {canManageGrn && (
            <form onSubmit={e => void handleCreateGrn(e)} className="procurement-requisition-grid">
              <select value={grnPoId} onChange={e => setGrnPoId(e.target.value)}>
                <option value="">Select approved PO…</option>
                {purchaseOrders.map(po => (
                  <option key={po.id} value={po.id}>{po.purchaseOrderNumber} · {po.vendorName}</option>
                ))}
              </select>
              <input placeholder="Supplier challan/invoice" value={grnChallan} onChange={e => setGrnChallan(e.target.value)} required />
              <input placeholder="Target store code" value={grnStore} onChange={e => setGrnStore(e.target.value)} />
              <input type="number" placeholder="Accepted qty" value={grnAcceptedQty} onChange={e => setGrnAcceptedQty(e.target.value)} required />
              <input placeholder="Batch number" value={grnBatch} onChange={e => setGrnBatch(e.target.value)} />
              <button type="submit" disabled={busy}>Record GRN</button>
            </form>
          )}
          <ul>
            {grns.map(g => (
              <li key={g.id}>
                <strong>{g.grnNumber}</strong> · PO {g.purchaseOrderNumber} · Store {g.targetStoreCode} · {g.inspectionStatus}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === "inventory" && (
        <div className="search-panel">
          <h3>Store Stock Lots, Transfers &amp; Valuation</h3>
          {valuation && (
            <p className="result-count" role="status">
              Total qty: {valuation.totalQuantityOnHand} · Valuation: {valuation.totalValuationAmount} · Reconciled: {valuation.isReconciled ? "Yes" : "No"}
            </p>
          )}
          <ul>
            {lots.map(lot => (
              <li key={lot.id}>
                <strong>{lot.storeCode} · {lot.itemCode}</strong> ({lot.description}) · Batch {lot.batchNumber ?? "—"} · On hand: {lot.quantityOnHand} {lot.unit}
                {canManageInv && lot.quantityOnHand > 0 && (
                  <span className="registration-actions">
                    <input aria-label={`Target store for ${lot.itemCode}`} value={transferTarget} onChange={e => setTransferTarget(e.target.value)} />
                    <input aria-label={`Transfer qty for ${lot.itemCode}`} type="number" min="0.01" step="0.01" value={transferQty} onChange={e => setTransferQty(e.target.value)} />
                    <button type="button" className="secondary-action" onClick={() => void transferStoreInventory(baseUrl, accessToken, tenantId, hospitalId, { sourceLotId: lot.id, targetStoreCode: transferTarget, quantity: Number(transferQty), reason: "UI store transfer" }).then(() => loadTab(), err => setError(getErr(err)))}>
                      Transfer
                    </button>
                    <button type="button" className="secondary-action" onClick={() => void adjustStoreInventory(baseUrl, accessToken, tenantId, hospitalId, { stockLotId: lot.id, quantityDelta: 1, reason: "Cycle count +1" }).then(() => loadTab(), err => setError(getErr(err)))}>
                      Adjust +1
                    </button>
                    <button type="button" className="secondary-action" onClick={() => void writeOffInventoryStock(baseUrl, accessToken, tenantId, hospitalId, { stockLotId: lot.id, quantity: 1, writeOffType: "Wastage", reason: "Damaged unit" }).then(() => loadTab(), err => setError(getErr(err)))}>
                      Write-off 1
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {movements.length > 0 && (
            <ul>
              {movements.slice(0, 8).map(m => (
                <li key={m.id}>{m.movementType} · {m.storeCode} · {m.itemCode} · Δ {m.quantityDelta} → {m.balanceAfter}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
