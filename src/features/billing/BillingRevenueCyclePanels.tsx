import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  ApiError,
  collectPatientAdvanceDeposit,
  createBillingRefundRequest,
  getDepartmentBillingSummary,
  getPatientAdvanceDeposit,
  listBillingReconciliations,
  listBillingRefundRequests,
  listPatientBillingCharges,
  openBillingReconciliation,
  postChargesToInvoice,
  reviewBillingReconciliation,
  reviewBillingRefundRequest,
  settleBillingRefundRequest,
  type BillingReconciliationBatch,
  type BillingRefundRequest,
  type DepartmentBillingSummary,
  type PatientAdvanceDeposit,
  type PatientBillingCharge
} from "../../api/heapcare";

type RevenueTab = "charges" | "deposits" | "refunds" | "reconciliation" | "departments";

export interface BillingRevenueCyclePanelsProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  departmentId: string;
  businessDate: string;
  permissions: string[];
}

function errMsg(err: unknown): string {
  return err instanceof ApiError || err instanceof Error ? err.message : "Billing operation failed.";
}

export function BillingRevenueCyclePanels({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  departmentId,
  businessDate,
  permissions
}: BillingRevenueCyclePanelsProps) {
  const canReadCharges = permissions.includes("billing.invoice.read") || permissions.includes("billing.charge.manage");
  const canManageCharges = permissions.includes("billing.charge.manage");
  const canReadDeposits = permissions.includes("billing.deposit.read");
  const canManageDeposits = permissions.includes("billing.deposit.manage");
  const canReadRefunds = permissions.includes("billing.refund.read");
  const canRequestRefund = permissions.includes("billing.refund.request");
  const canApproveRefund = permissions.includes("billing.refund.approve");
  const canReadRecon = permissions.includes("billing.reconciliation.read");
  const canManageRecon = permissions.includes("billing.reconciliation.manage");
  const canReadReports = permissions.includes("billing.report.read");

  const [tab, setTab] = useState<RevenueTab>("charges");
  const [charges, setCharges] = useState<PatientBillingCharge[]>([]);
  const [depositPatientId, setDepositPatientId] = useState("");
  const [deposit, setDeposit] = useState<PatientAdvanceDeposit | null>(null);
  const [depositAmount, setDepositAmount] = useState("");
  const [depositMethod, setDepositMethod] = useState("Cash");
  const [refunds, setRefunds] = useState<BillingRefundRequest[]>([]);
  const [refInvoiceId, setRefInvoiceId] = useState("");
  const [refDocType, setRefDocType] = useState("CreditNote");
  const [refAmount, setRefAmount] = useState("");
  const [refReason, setRefReason] = useState("");
  const [recons, setRecons] = useState<BillingReconciliationBatch[]>([]);
  const [deptSummary, setDeptSummary] = useState<DepartmentBillingSummary | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadTab = useCallback(async () => {
    if (!hospitalId || !tenantId || !accessToken) return;
    setError("");
    try {
      if (tab === "charges" && canReadCharges) {
        const page = await listPatientBillingCharges(baseUrl, accessToken, tenantId, hospitalId);
        setCharges(page.items);
      } else if (tab === "refunds" && canReadRefunds) {
        const page = await listBillingRefundRequests(baseUrl, accessToken, tenantId, hospitalId);
        setRefunds(page.items);
      } else if (tab === "reconciliation" && canReadRecon) {
        const page = await listBillingReconciliations(baseUrl, accessToken, tenantId, hospitalId);
        setRecons(page.items);
      } else if (tab === "departments" && canReadReports) {
        const summary = await getDepartmentBillingSummary(baseUrl, accessToken, tenantId, hospitalId, businessDate, businessDate);
        setDeptSummary(summary);
      }
    } catch (loadError) {
      setError(errMsg(loadError));
    }
  }, [accessToken, baseUrl, businessDate, canReadCharges, canReadRecon, canReadRefunds, canReadReports, hospitalId, tab, tenantId]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  async function handleDepositLookup(e: FormEvent) {
    e.preventDefault();
    if (!depositPatientId.trim() || !canReadDeposits) return;
    setError("");
    try {
      const res = await getPatientAdvanceDeposit(baseUrl, accessToken, tenantId, hospitalId, depositPatientId.trim());
      setDeposit(res);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleDepositCollect(e: FormEvent) {
    e.preventDefault();
    if (!depositPatientId.trim() || !(Number(depositAmount) > 0)) return;
    setError("");
    try {
      await collectPatientAdvanceDeposit(baseUrl, accessToken, tenantId, hospitalId, depositPatientId.trim(), {
        amount: Number(depositAmount),
        method: depositMethod,
        notes: "Advance deposit collected"
      });
      setNotice(`Collected ${depositAmount} advance deposit.`);
      setDepositAmount("");
      const updated = await getPatientAdvanceDeposit(baseUrl, accessToken, tenantId, hospitalId, depositPatientId.trim());
      setDeposit(updated);
    } catch (err) {
      setError(errMsg(err));
    }
  }

  async function handleCreateRefund(e: FormEvent) {
    e.preventDefault();
    if (!refInvoiceId.trim() || !refReason.trim() || !(Number(refAmount) > 0)) return;
    setError("");
    try {
      const created = await createBillingRefundRequest(baseUrl, accessToken, tenantId, hospitalId, refInvoiceId.trim(), {
        documentType: refDocType,
        amount: Number(refAmount),
        refundMethod: refDocType === "Refund" ? "Cash" : null,
        reason: refReason.trim()
      });
      setNotice(`Created ${created.requestNumber} (${created.status}).`);
      setRefReason("");
      await loadTab();
    } catch (err) {
      setError(errMsg(err));
    }
  }

  return (
    <div className="billing-revenue-cycle-panels" aria-label="Revenue cycle operations">
      <div className="tab-strip" role="tablist" aria-label="Revenue cycle sections">
        {canReadCharges && <button type="button" role="tab" aria-selected={tab === "charges"} className={tab === "charges" ? "selected" : undefined} onClick={() => setTab("charges")}>Pending Charges</button>}
        {canReadDeposits && <button type="button" role="tab" aria-selected={tab === "deposits"} className={tab === "deposits" ? "selected" : undefined} onClick={() => setTab("deposits")}>Advance Deposits</button>}
        {canReadRefunds && <button type="button" role="tab" aria-selected={tab === "refunds"} className={tab === "refunds" ? "selected" : undefined} onClick={() => setTab("refunds")}>Refunds &amp; Credit Notes</button>}
        {canReadRecon && <button type="button" role="tab" aria-selected={tab === "reconciliation"} className={tab === "reconciliation" ? "selected" : undefined} onClick={() => setTab("reconciliation")}>Shift Reconciliation</button>}
        {canReadReports && <button type="button" role="tab" aria-selected={tab === "departments"} className={tab === "departments" ? "selected" : undefined} onClick={() => setTab("departments")}>Department Summary</button>}
      </div>

      <p className="helper-text">Operational non-statutory documents only until statutory tax &amp; finance sign-off is approved.</p>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      {tab === "charges" && canReadCharges && (
        <div className="search-panel">
          <h3>Captured OPD/IPD Charges ({charges.length})</h3>
          <ul>
            {charges.map(c => (
              <li key={c.id}>
                <strong>{c.serviceCode} · {c.description}</strong> · {c.encounterType} · Net {c.netAmount} · {c.status}
                {canManageCharges && c.status === "Pending" && (
                  <button type="button" className="secondary-action" onClick={() => void postChargesToInvoice(baseUrl, accessToken, tenantId, hospitalId, [c.id]).then(inv => { setNotice(`Posted to ${inv.invoiceNumber}.`); return loadTab(); }, err => setError(errMsg(err)))}>
                    Post to invoice
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "deposits" && canReadDeposits && (
        <div className="search-panel">
          <h3>Patient Advance Deposit Wallet</h3>
          <form onSubmit={e => void handleDepositLookup(e)} className="inline-filter-bar">
            <input placeholder="Patient UUID" value={depositPatientId} onChange={e => setDepositPatientId(e.target.value)} required />
            <button type="submit">Load deposit</button>
          </form>
          {deposit && (
            <p className="result-count" role="status">
              Current advance balance: {deposit.currentBalance} (Collected: {deposit.totalCollected}, Applied: {deposit.totalApplied})
            </p>
          )}
          {canManageDeposits && (
            <form onSubmit={e => void handleDepositCollect(e)} className="inline-filter-bar">
              <input type="number" min="0.01" step="0.01" placeholder="Amount" value={depositAmount} onChange={e => setDepositAmount(e.target.value)} required />
              <select value={depositMethod} onChange={e => setDepositMethod(e.target.value)}>
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="BankTransfer">BankTransfer</option>
              </select>
              <button type="submit">Collect advance</button>
            </form>
          )}
        </div>
      )}

      {tab === "refunds" && canReadRefunds && (
        <div className="search-panel">
          <h3>Maker-Checker Refunds &amp; Credit Notes</h3>
          {canRequestRefund && (
            <form onSubmit={e => void handleCreateRefund(e)} className="inline-filter-bar">
              <input placeholder="Invoice UUID" value={refInvoiceId} onChange={e => setRefInvoiceId(e.target.value)} required />
              <select value={refDocType} onChange={e => setRefDocType(e.target.value)}>
                <option value="CreditNote">CreditNote</option>
                <option value="Refund">Refund</option>
              </select>
              <input type="number" min="0.01" step="0.01" placeholder="Amount" value={refAmount} onChange={e => setRefAmount(e.target.value)} required />
              <input placeholder="Reason" value={refReason} onChange={e => setRefReason(e.target.value)} required />
              <button type="submit">Request refund/credit</button>
            </form>
          )}
          <ul>
            {refunds.map(r => (
              <li key={r.id}>
                <strong>{r.requestNumber}</strong> · {r.invoiceNumber} · {r.documentType} {r.amount} · {r.status}
                {canApproveRefund && r.status === "Requested" && (
                  <button type="button" className="secondary-action" onClick={() => void reviewBillingRefundRequest(baseUrl, accessToken, tenantId, hospitalId, r.id, { approve: true, reviewNotes: "Approved in UI" }).then(() => loadTab(), err => setError(errMsg(err)))}>
                    Approve
                  </button>
                )}
                {canApproveRefund && r.status === "Approved" && (
                  <button type="button" onClick={() => void settleBillingRefundRequest(baseUrl, accessToken, tenantId, hospitalId, r.id, { settlementReference: "SETTLED-UI" }).then(() => loadTab(), err => setError(errMsg(err)))}>
                    Settle
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "reconciliation" && canReadRecon && (
        <div className="search-panel">
          <h3>Cashier Shift Reconciliation</h3>
          {canManageRecon && (
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const start = new Date(now.getTime() - 8 * 3600 * 1000);
                void openBillingReconciliation(baseUrl, accessToken, tenantId, hospitalId, {
                  businessDate,
                  timeZoneId: "Asia/Kolkata",
                  shiftLabel: "Shift",
                  windowStartUtc: start.toISOString(),
                  windowEndUtc: now.toISOString(),
                  departmentId: departmentId || null
                }).then(() => loadTab(), err => setError(errMsg(err)));
              }}
            >
              Open reconciliation batch
            </button>
          )}
          <ul>
            {recons.map(b => (
              <li key={b.id}>
                <strong>{b.batchNumber}</strong> · {b.shiftLabel} · Expected Net {b.expectedNetTotal} · Counted {b.countedNetTotal} · Variance {b.varianceAmount} · {b.status}
                {canManageRecon && b.status === "Submitted" && (
                  <button type="button" className="secondary-action" onClick={() => void reviewBillingReconciliation(baseUrl, accessToken, tenantId, hospitalId, b.id, { approveAndClose: true, reviewNotes: "Closed" }).then(() => loadTab(), err => setError(errMsg(err)))}>
                    Approve &amp; Close
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === "departments" && canReadReports && deptSummary && (
        <div className="search-panel">
          <h3>Department Revenue Summary ({deptSummary.fromDate})</h3>
          <p className="result-count">Total invoiced net: {deptSummary.totalInvoicedNet} · Collected: {deptSummary.totalCollected} · Refunded: {deptSummary.totalRefunded}</p>
          <ul>
            {deptSummary.departments.map(d => (
              <li key={d.departmentId}>
                <strong>{d.departmentName}</strong> · Invoices {d.invoiceCount} · Net {d.netInvoiced} · Collected {d.collectedAmount} · Balance {d.outstandingBalance}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
