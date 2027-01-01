import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  acknowledgePharmacyHandoff,
  ApiError,
  closePharmacyRecall,
  createPharmacyDispense,
  createPharmacyDispenseReturn,
  createPharmacyIntervention,
  getPharmacyRecallAffectedDispenses,
  initiatePharmacyRecall,
  listMedicationCatalogue,
  listPharmacyDispenses,
  listPharmacyHandoffs,
  listPharmacyInterventions,
  listPharmacyRecalls,
  listPharmacyStockLots,
  listPharmacyStockMovements,
  quarantinePharmacyStockLot,
  receivePharmacyStockLot,
  recordPharmacyLotWastage,
  rejectPharmacyHandoff,
  resolvePharmacyIntervention,
  type MedicationCatalogueItem,
  type PharmacyBatchRecall,
  type PharmacyDispense,
  type PharmacyHandoffQueueItem,
  type PharmacyIntervention,
  type PharmacyRecallAffectedDispense,
  type PharmacyStockLot,
  type PharmacyStockMovement
} from "../../api/heapcare";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";
import { evaluatePharmacyBatchAlerts } from "../../utils/tpaAndPharmacy";
import "./PharmacyHandoffWorkspace.css";

type PharmacyTab = "handoffs" | "dispense" | "inventory" | "returns-recalls";

export interface PharmacyWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalName: string;
  permissions: string[];
  isActive: boolean;
  onBusyChange?: (busy: boolean) => void;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export function PharmacyWorkspace({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  hospitalName,
  permissions,
  isActive,
  onBusyChange
}: PharmacyWorkspaceProps) {
  const canReadInbox = permissions.includes("pharmacy.prescription.read");
  const canManageInbox = permissions.includes("pharmacy.prescription.manage");
  const canDispense = permissions.includes("pharmacy.dispense.manage");
  const canReadInventory = permissions.includes("pharmacy.inventory.read");
  const canManageInventory = permissions.includes("pharmacy.inventory.manage");
  const canReturn = permissions.includes("pharmacy.return.manage");
  const canRecall = permissions.includes("pharmacy.recall.manage");
  const canReadCatalogue = permissions.includes("medication.catalogue.read");

  const defaultTab: PharmacyTab = canReadInbox
    ? "handoffs"
    : canReadInventory
      ? "inventory"
      : canRecall || canReturn
        ? "returns-recalls"
        : "handoffs";
  const [activeTab, setActiveTab] = useState<PharmacyTab>(defaultTab);
  const [loading, setLoading] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Inbox / Handoffs
  const [handoffs, setHandoffs] = useState<PharmacyHandoffQueueItem[]>([]);
  const [handoffFilter, setHandoffFilter] = useState("Pending");
  const [handoffSearch, setHandoffSearch] = useState("");
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});

  // Dispense & Interventions
  const [selectedRxId, setSelectedRxId] = useState("");
  const [dispenseQty, setDispenseQty] = useState<Record<string, string>>({});
  const [subMedId, setSubMedId] = useState<Record<string, string>>({});
  const [subReason, setSubReason] = useState<Record<string, string>>({});
  const [subApprovedBy, setSubApprovedBy] = useState<Record<string, string>>({});
  const [dispenseNotes, setDispenseNotes] = useState("");
  const [interventions, setInterventions] = useState<PharmacyIntervention[]>([]);
  const [intReasonCode, setIntReasonCode] = useState("DosageClarification");
  const [intSeverity, setIntSeverity] = useState("Moderate");
  const [intNote, setIntNote] = useState("");

  // Inventory & FEFO Lots
  const [lots, setLots] = useState<PharmacyStockLot[]>([]);
  const [movements, setMovements] = useState<PharmacyStockMovement[]>([]);
  const [catalogue, setCatalogue] = useState<MedicationCatalogueItem[]>([]);
  const [lotMedId, setLotMedId] = useState("");
  const [lotBatch, setLotBatch] = useState("");
  const [lotExpiry, setLotExpiry] = useState("");
  const [lotQty, setLotQty] = useState("");
  const [lotCost, setLotCost] = useState("10.00");
  const [lotGrnRef, setLotGrnRef] = useState("");
  const [lotActionReason, setLotActionReason] = useState<Record<string, string>>({});
  const [lotWastageQty, setLotWastageQty] = useState<Record<string, string>>({});

  // Returns & Recalls
  const [dispenses, setDispenses] = useState<PharmacyDispense[]>([]);
  const [selectedDispenseId, setSelectedDispenseId] = useState("");
  const [returnMode, setReturnMode] = useState("PatientReturn");
  const [returnDisposition, setReturnDisposition] = useState("ReturnRestock");
  const [returnQty, setReturnQty] = useState("1");
  const [returnReason, setReturnReason] = useState("");
  const [recalls, setRecalls] = useState<PharmacyBatchRecall[]>([]);
  const [recallMedId, setRecallMedId] = useState("");
  const [recallBatch, setRecallBatch] = useState("");
  const [recallReason, setRecallReason] = useState("");
  const [recallRef, setRecallRef] = useState("");
  const [affectedDispenses, setAffectedDispenses] = useState<PharmacyRecallAffectedDispense[]>([]);
  const [selectedRecallId, setSelectedRecallId] = useState("");

  useEffect(() => {
    onBusyChange?.(loading || acting);
  }, [loading, acting, onBusyChange]);

  const loadWorkspaceData = useCallback(async () => {
    if (!isActive || !tenantId || !hospitalId || !accessToken) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const tasks: Promise<void>[] = [];
      if (canReadInbox) {
        tasks.push(
          listPharmacyHandoffs(baseUrl, accessToken, tenantId, hospitalId, handoffFilter, handoffSearch)
            .then(page => {
              setHandoffs(page.items);
              if (!selectedRxId && page.items.length > 0) {
                setSelectedRxId(page.items[0].prescriptionId);
              }
            }),
          listPharmacyDispenses(baseUrl, accessToken, tenantId, hospitalId)
            .then(page => {
              setDispenses(page.items);
              if (!selectedDispenseId && page.items.length > 0) {
                setSelectedDispenseId(page.items[0].id);
              }
            })
        );
      }
      if (canReadInventory) {
        tasks.push(
          listPharmacyStockLots(baseUrl, accessToken, tenantId, hospitalId, { includeDepleted: false })
            .then(page => setLots(page.items)),
          listPharmacyStockMovements(baseUrl, accessToken, tenantId, hospitalId)
            .then(page => setMovements(page.items))
        );
      }
      if (canReadCatalogue) {
        tasks.push(
          listMedicationCatalogue(baseUrl, accessToken, tenantId, hospitalId)
            .then(page => {
              setCatalogue(page.items);
              if (!lotMedId && page.items.length > 0) {
                setLotMedId(page.items[0].id);
              }
            })
        );
      }
      if (canRecall) {
        tasks.push(
          listPharmacyRecalls(baseUrl, accessToken, tenantId, hospitalId)
            .then(page => setRecalls(page.items))
        );
      }
      await Promise.all(tasks);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load pharmacy workspace data."));
    } finally {
      setLoading(false);
    }
  }, [
    accessToken, baseUrl, canReadCatalogue, canReadInbox, canReadInventory, canRecall,
    handoffFilter, handoffSearch, hospitalId, isActive, lotMedId, selectedDispenseId, selectedRxId, tenantId
  ]);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!isActive || !canReadInbox || !selectedRxId) {
      setInterventions([]);
      return;
    }
    void listPharmacyInterventions(baseUrl, accessToken, tenantId, hospitalId, selectedRxId)
      .then(setInterventions)
      .catch(() => setInterventions([]));
  }, [accessToken, baseUrl, canReadInbox, hospitalId, isActive, selectedRxId, tenantId]);

  const selectedRx = useMemo(
    () => handoffs.find(item => item.prescriptionId === selectedRxId) ?? null,
    [handoffs, selectedRxId]
  );

  const selectedDispense = useMemo(
    () => dispenses.find(item => item.id === selectedDispenseId) ?? null,
    [dispenses, selectedDispenseId]
  );

  async function handleHandoffDecision(item: PharmacyHandoffQueueItem, decision: "acknowledge" | "reject") {
    const reason = (decisionReasons[item.handoffId] ?? "").trim();
    if (decision === "reject" && !reason) {
      setError("Enter a clear reason before rejecting a prescription hand-off.");
      return;
    }
    setActing(true);
    setError("");
    setNotice("");
    try {
      if (decision === "acknowledge") {
        await acknowledgePharmacyHandoff(baseUrl, accessToken, tenantId, hospitalId, item.prescriptionId, item.handoffId);
        setNotice(`Acknowledged ${item.prescriptionNumber} for pharmacy fulfillment.`);
      } else {
        await rejectPharmacyHandoff(baseUrl, accessToken, tenantId, hospitalId, item.prescriptionId, item.handoffId, { reason });
        setNotice(`Rejected hand-off for ${item.prescriptionNumber}.`);
      }
      await loadWorkspaceData();
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not update pharmacy hand-off."));
    } finally {
      setActing(false);
    }
  }

  async function handleDispenseSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedRx) {
      return;
    }
    const lines = selectedRx.items
      .map(item => {
        const rawQty = dispenseQty[item.id];
        const qty = rawQty === undefined ? item.remainingQuantity : Number(rawQty);
        if (!Number.isFinite(qty) || qty <= 0) {
          return null;
        }
        const subId = (subMedId[item.id] ?? "").trim() || null;
        return {
          prescriptionItemId: item.id,
          quantity: qty,
          substituteMedicationCatalogueItemId: subId,
          substitutionReason: subId ? (subReason[item.id] ?? "").trim() || null : null,
          substitutionApprovedBy: subId ? (subApprovedBy[item.id] ?? "").trim() || null : null
        };
      })
      .filter((line): line is NonNullable<typeof line> => line !== null);

    if (lines.length === 0) {
      setError("Enter at least one positive quantity to dispense.");
      return;
    }
    setActing(true);
    setError("");
    setNotice("");
    try {
      const dispense = await createPharmacyDispense(
        baseUrl,
        accessToken,
        tenantId,
        hospitalId,
        selectedRx.prescriptionId,
        {
          lines,
          idempotencyKey: `ui-${selectedRx.prescriptionId}-${Date.now()}`,
          notes: dispenseNotes.trim() || null
        }
      );
      setNotice(`Recorded dispense ${dispense.dispenseNumber} (${dispense.isPartial ? "Partial" : "Complete"}).`);
      setDispenseNotes("");
      await loadWorkspaceData();
    } catch (dispenseError) {
      setError(getErrorMessage(dispenseError, "Could not dispense prescription."));
    } finally {
      setActing(false);
    }
  }

  async function handleCreateIntervention(event: FormEvent) {
    event.preventDefault();
    if (!selectedRx || !intNote.trim()) {
      setError("Select a prescription and enter an intervention note.");
      return;
    }
    setActing(true);
    setError("");
    try {
      await createPharmacyIntervention(baseUrl, accessToken, tenantId, hospitalId, selectedRx.prescriptionId, {
        reasonCode: intReasonCode,
        severity: intSeverity,
        clinicalNote: intNote.trim(),
        clarificationRequested: true
      });
      setIntNote("");
      const updated = await listPharmacyInterventions(baseUrl, accessToken, tenantId, hospitalId, selectedRx.prescriptionId);
      setInterventions(updated);
      setNotice("Pharmacist intervention recorded.");
    } catch (intError) {
      setError(getErrorMessage(intError, "Could not record pharmacist intervention."));
    } finally {
      setActing(false);
    }
  }

  async function handleReceiveLot(event: FormEvent) {
    event.preventDefault();
    if (!lotMedId.trim() || !lotBatch.trim() || !lotExpiry || !(Number(lotQty) > 0)) {
      setError("Medication, batch number, expiry date and positive quantity are required.");
      return;
    }
    setActing(true);
    setError("");
    setNotice("");
    try {
      const lot = await receivePharmacyStockLot(baseUrl, accessToken, tenantId, hospitalId, {
        medicationCatalogueItemId: lotMedId.trim(),
        batchNumber: lotBatch.trim(),
        expiryDate: lotExpiry,
        quantity: Number(lotQty),
        unitCost: Number(lotCost) || 0,
        grnReference: lotGrnRef.trim() || null
      });
      setNotice(`Received batch ${lot.batchNumber} (${lot.quantityOnHand} units) into pharmacy FEFO stock.`);
      setLotBatch("");
      setLotQty("");
      setLotGrnRef("");
      await loadWorkspaceData();
    } catch (lotError) {
      setError(getErrorMessage(lotError, "Could not receive pharmacy stock lot."));
    } finally {
      setActing(false);
    }
  }

  async function handleQuarantineLot(lot: PharmacyStockLot, quarantine: boolean) {
    const reason = (lotActionReason[lot.id] ?? "").trim() || (quarantine ? "Pharmacist quarantine" : "Released after check");
    setActing(true);
    setError("");
    try {
      await quarantinePharmacyStockLot(baseUrl, accessToken, tenantId, hospitalId, lot.id, { quarantine, reason });
      setNotice(`${quarantine ? "Quarantined" : "Released"} batch ${lot.batchNumber}.`);
      await loadWorkspaceData();
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not update lot quarantine status."));
    } finally {
      setActing(false);
    }
  }

  async function handleLotWastage(lot: PharmacyStockLot) {
    const qty = Number(lotWastageQty[lot.id] ?? "0");
    const reason = (lotActionReason[lot.id] ?? "").trim();
    if (!(qty > 0) || !reason) {
      setError("Enter a positive wastage quantity and reason for the selected lot.");
      return;
    }
    setActing(true);
    setError("");
    try {
      await recordPharmacyLotWastage(baseUrl, accessToken, tenantId, hospitalId, lot.id, { quantity: qty, reason });
      setNotice(`Recorded ${qty} wastage units on batch ${lot.batchNumber}.`);
      await loadWorkspaceData();
    } catch (actionError) {
      setError(getErrorMessage(actionError, "Could not record lot wastage."));
    } finally {
      setActing(false);
    }
  }

  async function handleReturnSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedDispense || !returnReason.trim()) {
      setError("Select a dispense and enter a return reason.");
      return;
    }
    const firstAlloc = selectedDispense.items.flatMap(i => i.allocations).find(a => a.quantityAllocated - a.quantityReturned > 0);
    if (!firstAlloc) {
      setError("No returnable dispense allocations remain on this dispense.");
      return;
    }
    const qty = Number(returnQty);
    if (!(qty > 0)) {
      setError("Enter a positive return quantity.");
      return;
    }
    setActing(true);
    setError("");
    try {
      const ret = await createPharmacyDispenseReturn(baseUrl, accessToken, tenantId, hospitalId, selectedDispense.id, {
        returnMode,
        reason: returnReason.trim(),
        items: [{ dispenseAllocationId: firstAlloc.id, quantity: qty, disposition: returnDisposition }]
      });
      setNotice(`Processed ${ret.returnNumber} (${returnDisposition}).`);
      setReturnReason("");
      await loadWorkspaceData();
    } catch (retError) {
      setError(getErrorMessage(retError, "Could not record dispense return."));
    } finally {
      setActing(false);
    }
  }

  async function handleInitiateRecall(event: FormEvent) {
    event.preventDefault();
    if (!recallBatch.trim() || !recallReason.trim()) {
      setError("Batch number and recall reason are required.");
      return;
    }
    setActing(true);
    setError("");
    try {
      const recall = await initiatePharmacyRecall(baseUrl, accessToken, tenantId, hospitalId, {
        medicationCatalogueItemId: recallMedId.trim() || null,
        batchNumber: recallBatch.trim(),
        reason: recallReason.trim(),
        regulatoryReference: recallRef.trim() || null
      });
      setNotice(`Initiated recall ${recall.recallNumber} (${recall.lotsQuarantinedCount} lots quarantined).`);
      setRecallBatch("");
      setRecallReason("");
      setRecallRef("");
      await loadWorkspaceData();
    } catch (recallError) {
      setError(getErrorMessage(recallError, "Could not initiate batch recall."));
    } finally {
      setActing(false);
    }
  }

  async function handleLoadAffected(recallId: string) {
    setSelectedRecallId(recallId);
    setActing(true);
    setError("");
    try {
      const rows = await getPharmacyRecallAffectedDispenses(baseUrl, accessToken, tenantId, hospitalId, recallId);
      setAffectedDispenses(rows);
    } catch (traceError) {
      setError(getErrorMessage(traceError, "Could not load recall traceability."));
    } finally {
      setActing(false);
    }
  }

  return (
    <section id="pharmacy" className="panel pharmacy-handoff-section" aria-label="Pharmacy operations">
      <div className="section-heading">
        <div>
          <h2>Pharmacy operations</h2>
          <p>
            Hospital-scoped prescription hand-offs, FEFO stock lots, partial &amp; full dispensing,
            pharmacist interventions, returns and batch recalls for <strong>{hospitalName}</strong>.
          </p>
        </div>
        <button type="button" className="secondary-action" onClick={() => void loadWorkspaceData()} disabled={loading || acting}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      <div className="tab-strip" role="tablist" aria-label="Pharmacy sections">
        {canReadInbox && (
          <button type="button" role="tab" aria-selected={activeTab === "handoffs"} className={activeTab === "handoffs" ? "selected" : undefined} onClick={() => setActiveTab("handoffs")}>
            Handoffs &amp; Ack ({handoffs.length})
          </button>
        )}
        {(canReadInbox || canDispense) && (
          <button type="button" role="tab" aria-selected={activeTab === "dispense"} className={activeTab === "dispense" ? "selected" : undefined} onClick={() => setActiveTab("dispense")}>
            Dispense &amp; Interventions
          </button>
        )}
        {(canReadInventory || canManageInventory) && (
          <button type="button" role="tab" aria-selected={activeTab === "inventory"} className={activeTab === "inventory" ? "selected" : undefined} onClick={() => setActiveTab("inventory")}>
            Inventory &amp; FEFO ({lots.length})
          </button>
        )}
        {(canReturn || canRecall || canReadInbox) && (
          <button type="button" role="tab" aria-selected={activeTab === "returns-recalls"} className={activeTab === "returns-recalls" ? "selected" : undefined} onClick={() => setActiveTab("returns-recalls")}>
            Returns &amp; Recalls
          </button>
        )}
      </div>

      {error && <p className="error-text" role="alert">{error}</p>}
      {notice && <p className="status-text" role="status">{notice}</p>}

      {activeTab === "handoffs" && canReadInbox && (
        <div className="pharmacy-tab-panel">
          <div className="inline-filter-bar">
            <label>
              Status
              <select value={handoffFilter} onChange={e => setHandoffFilter(e.target.value)}>
                <option value="">All hand-offs</option>
                <option value="Pending">Pending</option>
                <option value="Acknowledged">Acknowledged</option>
                <option value="Rejected">Rejected</option>
              </select>
            </label>
            <label>
              Search Rx
              <input type="search" value={handoffSearch} onChange={e => setHandoffSearch(e.target.value)} placeholder="RX number…" />
            </label>
          </div>
          {handoffs.length === 0 ? (
            <p className="helper-text">No prescription hand-offs match the current filter.</p>
          ) : (
            <div className="pharmacy-handoff-list">
              {handoffs.map(row => (
                <article className="pharmacy-handoff-card" key={row.handoffId}>
                  <div className="pharmacy-handoff-card-heading">
                    <div>
                      <strong>{row.prescriptionNumber}</strong>
                      <span>
                        {row.eventType} · {row.handoffStatus} · Fulfillment: {row.fulfillmentStatus} ·{" "}
                        {formatDateTimeInTimeZone(row.signedAtUtc ?? row.createdAtUtc, "UTC")}
                      </span>
                    </div>
                    <span className={`status-pill status-${row.handoffStatus.toLowerCase()}`}>{row.handoffStatus}</span>
                  </div>
                  <ul className="pharmacy-handoff-lines">
                    {row.items.map(item => (
                      <li key={item.id}>
                        <strong>{item.medicationDisplayName} ({item.strength})</strong>
                        <span>
                          Prescribed: {item.prescribedQuantity} · Dispensed: {item.dispensedQuantity} · Remaining: {item.remainingQuantity}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {canManageInbox && row.handoffStatus === "Pending" && (
                    <div className="pharmacy-handoff-decision">
                      <label htmlFor={`rx-reason-${row.handoffId}`}>Rejection reason (required only when rejecting)</label>
                      <textarea
                        id={`rx-reason-${row.handoffId}`}
                        rows={2}
                        value={decisionReasons[row.handoffId] ?? ""}
                        onChange={e => setDecisionReasons(cur => ({ ...cur, [row.handoffId]: e.target.value }))}
                      />
                      <div className="registration-actions">
                        <button type="button" disabled={acting} onClick={() => void handleHandoffDecision(row, "acknowledge")}>
                          Acknowledge hand-off
                        </button>
                        <button type="button" className="secondary-action" disabled={acting} onClick={() => void handleHandoffDecision(row, "reject")}>
                          Reject hand-off
                        </button>
                      </div>
                    </div>
                  )}
                  {canDispense && row.handoffStatus === "Acknowledged" && (
                    <div className="registration-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedRxId(row.prescriptionId);
                          setActiveTab("dispense");
                        }}
                      >
                        Open dispense workflow
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "dispense" && (
        <div className="pharmacy-tab-panel">
          <label>
            Select prescription
            <select value={selectedRxId} onChange={e => setSelectedRxId(e.target.value)}>
              <option value="">Choose prescription…</option>
              {handoffs.map(row => (
                <option key={row.handoffId} value={row.prescriptionId}>
                  {row.prescriptionNumber} ({row.handoffStatus} / {row.fulfillmentStatus})
                </option>
              ))}
            </select>
          </label>

          {selectedRx && (
            <>
              <form className="pharmacy-handoff-card" onSubmit={e => void handleDispenseSubmit(e)}>
                <h3>Dispense {selectedRx.prescriptionNumber}</h3>
                {selectedRx.items.map(item => (
                  <div className="pharmacy-dispense-line" key={item.id}>
                    <strong>{item.medicationDisplayName}</strong>
                    <span>Remaining: {item.remainingQuantity} / Prescribed: {item.prescribedQuantity}</span>
                    <div className="inline-filter-bar">
                      <label>
                        Dispense qty
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          max={item.remainingQuantity}
                          value={dispenseQty[item.id] ?? String(item.remainingQuantity)}
                          onChange={e => setDispenseQty(cur => ({ ...cur, [item.id]: e.target.value }))}
                        />
                      </label>
                      <label>
                        Approved substitute (optional)
                        <select
                          value={subMedId[item.id] ?? ""}
                          onChange={e => setSubMedId(cur => ({ ...cur, [item.id]: e.target.value }))}
                        >
                          <option value="">Prescribed medication (no substitution)</option>
                          {catalogue.filter(m => m.id !== item.medicationCatalogueItemId).map(m => (
                            <option key={m.id} value={m.id}>{m.displayName} ({m.code})</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {subMedId[item.id] && (
                      <div className="inline-filter-bar">
                        <label>
                          Substitution reason
                          <input
                            type="text"
                            value={subReason[item.id] ?? ""}
                            onChange={e => setSubReason(cur => ({ ...cur, [item.id]: e.target.value }))}
                          />
                        </label>
                        <label>
                          Approved by
                          <input
                            type="text"
                            value={subApprovedBy[item.id] ?? ""}
                            onChange={e => setSubApprovedBy(cur => ({ ...cur, [item.id]: e.target.value }))}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                ))}
                <label>
                  Dispense notes
                  <input type="text" value={dispenseNotes} onChange={e => setDispenseNotes(e.target.value)} />
                </label>
                {canDispense && (
                  <button type="submit" disabled={acting}>Record FEFO dispense</button>
                )}
              </form>

              <form className="pharmacy-handoff-card" onSubmit={e => void handleCreateIntervention(e)}>
                <h3>Pharmacist interventions ({interventions.length})</h3>
                <div className="inline-filter-bar">
                  <label>
                    Reason
                    <select value={intReasonCode} onChange={e => setIntReasonCode(e.target.value)}>
                      <option value="DosageClarification">Dosage clarification</option>
                      <option value="DrugInteraction">Drug interaction</option>
                      <option value="AllergyAlert">Allergy alert</option>
                      <option value="StockOutSubstitution">Stock-out substitution</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label>
                    Severity
                    <select value={intSeverity} onChange={e => setIntSeverity(e.target.value)}>
                      <option value="Low">Low</option>
                      <option value="Moderate">Moderate</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </label>
                </div>
                <label>
                  Clinical intervention note
                  <textarea rows={2} value={intNote} onChange={e => setIntNote(e.target.value)} />
                </label>
                {canDispense && <button type="submit" disabled={acting}>Record intervention</button>}
                {interventions.length > 0 && (
                  <ul className="pharmacy-handoff-lines">
                    {interventions.map(entry => (
                      <li key={entry.id}>
                        <strong>{entry.reasonCode} · {entry.severity} · {entry.clarificationStatus}</strong>
                        <span>{entry.clinicalNote}</span>
                        {canDispense && entry.clarificationStatus !== "Resolved" && (
                          <button
                            type="button"
                            className="secondary-action"
                            onClick={() => void resolvePharmacyIntervention(
                              baseUrl, accessToken, tenantId, hospitalId, selectedRx.prescriptionId, entry.id,
                              { status: "Resolved", resolutionNote: "Clarified and resolved by pharmacist." }
                            ).then(() => listPharmacyInterventions(baseUrl, accessToken, tenantId, hospitalId, selectedRx.prescriptionId).then(setInterventions))}
                          >
                            Mark resolved
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </form>
            </>
          )}
        </div>
      )}

      {activeTab === "inventory" && (
        <div className="pharmacy-tab-panel">
          {canManageInventory && (
            <form className="pharmacy-handoff-card" onSubmit={e => void handleReceiveLot(e)}>
              <h3>Receive FEFO stock lot</h3>
              <div className="inline-filter-bar">
                <label>
                  Medication
                  {catalogue.length > 0 ? (
                    <select value={lotMedId} onChange={e => setLotMedId(e.target.value)}>
                      {catalogue.map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.code})</option>
                      ))}
                    </select>
                  ) : (
                    <input type="text" value={lotMedId} onChange={e => setLotMedId(e.target.value)} placeholder="Medication UUID" />
                  )}
                </label>
                <label>
                  Batch number
                  <input type="text" value={lotBatch} onChange={e => setLotBatch(e.target.value)} required />
                </label>
                <label>
                  Expiry date
                  <input type="date" value={lotExpiry} onChange={e => setLotExpiry(e.target.value)} required />
                </label>
                <label>
                  Quantity
                  <input type="number" min="0.01" step="0.01" value={lotQty} onChange={e => setLotQty(e.target.value)} required />
                </label>
                <label>
                  Unit cost
                  <input type="number" min="0" step="0.01" value={lotCost} onChange={e => setLotCost(e.target.value)} />
                </label>
                <label>
                  GRN reference
                  <input type="text" value={lotGrnRef} onChange={e => setLotGrnRef(e.target.value)} />
                </label>
              </div>
              <button type="submit" disabled={acting}>Receive stock lot</button>
            </form>
          )}

          <div className="pharmacy-handoff-list">
            {(() => {
              const alerts = evaluatePharmacyBatchAlerts(
                lots.map(lot => ({
                  id: lot.id,
                  medicineName: lot.medicationDisplayName,
                  batchNumber: lot.batchNumber,
                  expiryDateIso: String(lot.expiryDate).slice(0, 10),
                  quantityOnHand: lot.quantityOnHand,
                  reorderLevel: 10
                }))
              );
              const alertById = new Map(alerts.map(a => [a.id, a]));
              const flaggedCount = alerts.filter(a => a.expiryStatus !== "Ok" || a.lowStock).length;
              return (
                <>
                  {lots.length > 0 && (
                    <div style={{
                      padding: "10px 14px",
                      borderRadius: "10px",
                      border: `1px solid ${flaggedCount > 0 ? "#f5d08a" : "#b7e1c4"}`,
                      background: flaggedCount > 0 ? "#fef7e6" : "#e6f6ec",
                      fontSize: "12.5px",
                      color: flaggedCount > 0 ? "#7c510a" : "#14532d",
                      fontWeight: 600
                    }}>
                      {flaggedCount > 0
                        ? `${flaggedCount} batch(es) flagged for expiry or low-stock reorder review (60-day window).`
                        : "All stock lots are within healthy expiry and quantity thresholds."}
                    </div>
                  )}
                  {lots.map(lot => {
                    const alert = alertById.get(lot.id);
                    return (
              <article className="pharmacy-handoff-card" key={lot.id}>
                <div className="pharmacy-handoff-card-heading">
                  <div>
                    <strong>{lot.medicationDisplayName} · Batch {lot.batchNumber}</strong>
                    <span>
                      Expires {lot.expiryDate} · On hand: {lot.quantityOnHand} · Available: {lot.availableQuantity}
                      {alert && alert.expiryStatus !== "Ok" ? ` · ${alert.expiryStatus} (${alert.daysToExpiry}d)` : ""}
                      {alert && alert.lowStock ? ` · Low stock (reorder ${alert.suggestedReorderQty})` : ""}
                    </span>
                  </div>
                  <span className="status-pill">{lot.status}{lot.isRecalled ? " (Recalled)" : ""}</span>
                </div>
                {(canManageInventory || canReturn) && (
                  <div className="inline-filter-bar">
                    <label>
                      Reason
                      <input
                        type="text"
                        value={lotActionReason[lot.id] ?? ""}
                        onChange={e => setLotActionReason(cur => ({ ...cur, [lot.id]: e.target.value }))}
                        placeholder="Quarantine / wastage reason"
                      />
                    </label>
                    {canManageInventory && !lot.isRecalled && (
                      <button
                        type="button"
                        className="secondary-action"
                        disabled={acting}
                        onClick={() => void handleQuarantineLot(lot, lot.status !== "Quarantined")}
                      >
                        {lot.status === "Quarantined" ? "Release quarantine" : "Quarantine lot"}
                      </button>
                    )}
                    {canReturn && lot.quantityOnHand > 0 && (
                      <>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          aria-label={`Wastage quantity for ${lot.batchNumber}`}
                          value={lotWastageQty[lot.id] ?? ""}
                          onChange={e => setLotWastageQty(cur => ({ ...cur, [lot.id]: e.target.value }))}
                          placeholder="Qty"
                        />
                        <button type="button" className="secondary-action" disabled={acting} onClick={() => void handleLotWastage(lot)}>
                          Record wastage
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
                    );
                  })}
                </>
              );
            })()}
          </div>

          {movements.length > 0 && (
            <div className="pharmacy-handoff-card">
              <h3>Recent stock movements</h3>
              <ul className="pharmacy-handoff-lines">
                {movements.slice(0, 10).map(mv => (
                  <li key={mv.id}>
                    <strong>{mv.movementType} ({mv.quantityDelta >= 0 ? `+${mv.quantityDelta}` : mv.quantityDelta})</strong>
                    <span>Balance after: {mv.balanceOnHandAfter} · {mv.reason ?? "System ledger entry"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {activeTab === "returns-recalls" && (
        <div className="pharmacy-tab-panel">
          {canReturn && (
            <form className="pharmacy-handoff-card" onSubmit={e => void handleReturnSubmit(e)}>
              <h3>Dispense returns &amp; reversals</h3>
              <div className="inline-filter-bar">
                <label>
                  Dispense
                  <select value={selectedDispenseId} onChange={e => setSelectedDispenseId(e.target.value)}>
                    <option value="">Select dispense…</option>
                    {dispenses.map(d => (
                      <option key={d.id} value={d.id}>{d.dispenseNumber} · {d.prescriptionNumber} ({d.status})</option>
                    ))}
                  </select>
                </label>
                <label>
                  Mode
                  <select value={returnMode} onChange={e => setReturnMode(e.target.value)}>
                    <option value="PatientReturn">Patient return</option>
                    <option value="DispenseReversal">Dispense reversal</option>
                  </select>
                </label>
                <label>
                  Disposition
                  <select value={returnDisposition} onChange={e => setReturnDisposition(e.target.value)}>
                    <option value="ReturnRestock">Return to FEFO stock</option>
                    <option value="ReturnWastage">Write off as wastage</option>
                  </select>
                </label>
                <label>
                  Quantity
                  <input type="number" min="0.01" step="0.01" value={returnQty} onChange={e => setReturnQty(e.target.value)} />
                </label>
              </div>
              <label>
                Return reason
                <input type="text" value={returnReason} onChange={e => setReturnReason(e.target.value)} required />
              </label>
              <button type="submit" disabled={acting || !selectedDispense}>Process return</button>
            </form>
          )}

          {canRecall && (
            <>
              <form className="pharmacy-handoff-card" onSubmit={e => void handleInitiateRecall(e)}>
                <h3>Initiate batch recall</h3>
                <div className="inline-filter-bar">
                  <label>
                    Medication (optional)
                    <select value={recallMedId} onChange={e => setRecallMedId(e.target.value)}>
                      <option value="">All medications with batch</option>
                      {catalogue.map(m => (
                        <option key={m.id} value={m.id}>{m.displayName} ({m.code})</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Batch number
                    <input type="text" value={recallBatch} onChange={e => setRecallBatch(e.target.value)} required />
                  </label>
                  <label>
                    Regulatory ref
                    <input type="text" value={recallRef} onChange={e => setRecallRef(e.target.value)} />
                  </label>
                </div>
                <label>
                  Recall reason
                  <input type="text" value={recallReason} onChange={e => setRecallReason(e.target.value)} required />
                </label>
                <button type="submit" disabled={acting}>Initiate batch recall</button>
              </form>

              <div className="pharmacy-handoff-list">
                {recalls.map(rc => (
                  <article className="pharmacy-handoff-card" key={rc.id}>
                    <div className="pharmacy-handoff-card-heading">
                      <div>
                        <strong>{rc.recallNumber} · Batch {rc.batchNumber}</strong>
                        <span>{rc.reason} · Quarantined lots: {rc.lotsQuarantinedCount} ({rc.unitsQuarantined} units)</span>
                      </div>
                      <span className="status-pill">{rc.status}</span>
                    </div>
                    <div className="registration-actions">
                      <button type="button" className="secondary-action" onClick={() => void handleLoadAffected(rc.id)}>
                        Trace affected dispenses
                      </button>
                      {rc.status === "Active" && (
                        <button
                          type="button"
                          onClick={() => void closePharmacyRecall(baseUrl, accessToken, tenantId, hospitalId, rc.id, {
                            closureNotes: "Quarantine and patient outreach completed."
                          }).then(() => loadWorkspaceData())}
                        >
                          Close recall
                        </button>
                      )}
                    </div>
                    {selectedRecallId === rc.id && affectedDispenses.length > 0 && (
                      <ul className="pharmacy-handoff-lines">
                        {affectedDispenses.map(row => (
                          <li key={`${row.dispenseId}:${row.stockLotId}`}>
                            <strong>{row.dispenseNumber} · {row.prescriptionNumber}</strong>
                            <span>Net quantity with patient: {row.netQuantityWithPatient}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
