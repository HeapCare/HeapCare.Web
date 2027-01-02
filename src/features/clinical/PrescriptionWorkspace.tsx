import { useEffect, useMemo, useState } from "react";
import { buildPrescriptionHtml, openPrintableHtmlWindow } from "../../utils/brandedPdf";
import {
  ApiError,
  cancelOpdPrescription,
  createMedicationCatalogueItem,
  createOpdPrescriptionDraft,
  listMedicationCatalogue,
  listOpdPrescriptionsForEncounter,
  signOpdPrescription,
  updateOpdPrescriptionDraft,
  type MedicationCatalogueItem,
  type OpdEncounter,
  type OpdPrescription,
  type OpdPrescriptionItemInput
} from "../../api/heapcare";

interface PrescriptionWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  encounter: OpdEncounter;
  permissions: string[];
  onBusyChange: (busy: boolean) => void;
}

interface DraftLine extends OpdPrescriptionItemInput {
  key: string;
}

function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The prescription request could not be completed. Try again.";
}

function fromPrescriptionItems(value: OpdPrescription): DraftLine[] {
  return value.items.map(item => ({
    key: item.id,
    medicationCatalogueItemId: item.medicationCatalogueItemId,
    dose: item.dose,
    route: item.route,
    frequency: item.frequency,
    durationDays: item.durationDays,
    quantity: item.quantity,
    instructions: item.instructions
  }));
}

function PrescriptionItemList({ items }: { items: OpdPrescription["items"] }) {
  return (
    <ul className="prescription-readonly-items">
      {items.map(item => (
        <li key={item.id}>
          <strong>{item.medicationDisplayName}</strong>
          <span>{item.genericName} · {item.strength} · {item.dosageForm}</span>
          <span>Dose: {item.dose} · Route: {item.route} · Frequency: {item.frequency}</span>
          <span>Duration: {item.durationDays} day(s) · Quantity: {item.quantity}</span>
          {item.instructions && <span>Instructions: {item.instructions}</span>}
        </li>
      ))}
    </ul>
  );
}

export function PrescriptionWorkspace({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  encounter,
  permissions,
  onBusyChange
}: PrescriptionWorkspaceProps) {
  const canRead = permissions.includes("prescription.read");
  const canManage = permissions.includes("prescription.manage");
  const canSign = permissions.includes("prescription.sign");
  const canCancel = permissions.includes("prescription.cancel");
  const canReadCatalogue = permissions.includes("medication.catalogue.read");
  const canManageCatalogue = permissions.includes("medication.catalogue.manage");
  const canCreateDraft = canManage && (encounter.status === "InProgress" || encounter.status === "Signed");

  const [catalogue, setCatalogue] = useState<MedicationCatalogueItem[]>([]);
  const [newMedCode, setNewMedCode] = useState("");
  const [newMedDisplayName, setNewMedDisplayName] = useState("");
  const [newMedGenericName, setNewMedGenericName] = useState("");
  const [newMedBrandName, setNewMedBrandName] = useState("");
  const [newMedDosageForm, setNewMedDosageForm] = useState("Tablet");
  const [newMedStrength, setNewMedStrength] = useState("");
  const [newMedDefaultRoute, setNewMedDefaultRoute] = useState("Oral");
  const [newMedNotice, setNewMedNotice] = useState("");
  const [catalogueSearch, setCatalogueSearch] = useState("");
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [catalogueError, setCatalogueError] = useState("");
  const [prescriptions, setPrescriptions] = useState<OpdPrescription[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [selectedPrescription, setSelectedPrescription] = useState<OpdPrescription | null>(null);
  const [reissueOfPrescriptionId, setReissueOfPrescriptionId] = useState<string | null>(null);
  const [items, setItems] = useState<DraftLine[]>([]);
  const [catalogueItemId, setCatalogueItemId] = useState("");
  const [dose, setDose] = useState("");
  const [route, setRoute] = useState("");
  const [frequency, setFrequency] = useState("");
  const [durationDays, setDurationDays] = useState("");
  const [quantity, setQuantity] = useState("");
  const [instructions, setInstructions] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedCatalogueItem = useMemo(
    () => catalogue.find(item => item.id === catalogueItemId) ?? null,
    [catalogue, catalogueItemId]
  );

  useEffect(() => {
    let cancelled = false;
    if (!canRead) {
      setPrescriptions([]);
      setLoading(false);
      setLoadError("");
      return;
    }
    setLoading(true);
    setLoadError("");
    listOpdPrescriptionsForEncounter(baseUrl, accessToken, tenantId, hospitalId, encounter.id)
      .then(values => {
        if (!cancelled) setPrescriptions(values);
      })
      .catch(reason => {
        if (!cancelled) setLoadError(messageFor(reason));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [baseUrl, accessToken, tenantId, hospitalId, encounter.id, canRead]);

  useEffect(() => {
    let cancelled = false;
    if (!canReadCatalogue) {
      setCatalogue([]);
      setCatalogueError("");
      return;
    }
    setCatalogueLoading(true);
    setCatalogueError("");
    listMedicationCatalogue(baseUrl, accessToken, tenantId, hospitalId, "", 1, 100)
      .then(page => {
        if (!cancelled) setCatalogue(page.items.filter(item => item.isActive));
      })
      .catch(reason => {
        if (!cancelled) setCatalogueError(messageFor(reason));
      })
      .finally(() => {
        if (!cancelled) setCatalogueLoading(false);
      });
    return () => { cancelled = true; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canReadCatalogue]);

  function beginNewDraft() {
    setSelectedPrescription(null);
    setReissueOfPrescriptionId(null);
    setItems([]);
    setCancelReason("");
    setError("");
    setSuccess("");
  }

  function selectDraft(value: OpdPrescription) {
    setSelectedPrescription(value);
    setReissueOfPrescriptionId(value.reissueOfPrescriptionId);
    setItems(fromPrescriptionItems(value));
    setCancelReason("");
    setError("");
    setSuccess("");
  }

  function prepareReplacement(value: OpdPrescription) {
    setSelectedPrescription(null);
    setReissueOfPrescriptionId(value.id);
    setItems(fromPrescriptionItems(value));
    setCancelReason("");
    setError("");
    setSuccess("Replacement draft prepared from the cancelled prescription. Review every line before saving.");
  }

  function resetLine() {
    setCatalogueItemId("");
    setDose("");
    setRoute("");
    setFrequency("");
    setDurationDays("");
    setQuantity("");
    setInstructions("");
  }

  function addLine() {
    setError("");
    if (!selectedCatalogueItem) {
      setError("Choose an active item from this hospital's medication catalogue.");
      return;
    }
    const parsedDuration = Number(durationDays);
    const parsedQuantity = Number(quantity);
    if (!dose.trim() || !route.trim() || !frequency.trim() ||
        !Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 365 ||
        !Number.isFinite(parsedQuantity) || parsedQuantity <= 0) {
      setError("Enter the dose, route, frequency, a duration from 1 to 365 days and a positive quantity. These are clinician-entered fields; the workspace does not recommend values.");
      return;
    }
    if (items.length >= 20) {
      setError("A prescription can contain no more than 20 distinct catalogue items.");
      return;
    }
    if (items.some(item => item.medicationCatalogueItemId === selectedCatalogueItem.id)) {
      setError("Each catalogue item can appear only once. Edit the existing line instead.");
      return;
    }
    setItems(current => [...current, {
      key: `new-${selectedCatalogueItem.id}-${current.length}-${Date.now()}`,
      medicationCatalogueItemId: selectedCatalogueItem.id,
      dose: dose.trim(),
      route: route.trim(),
      frequency: frequency.trim(),
      durationDays: parsedDuration,
      quantity: parsedQuantity,
      instructions: instructions.trim() || null
    }]);
    resetLine();
  }

  function removeLine(key: string) {
    setItems(current => current.filter(item => item.key !== key));
  }

  function updateLine(key: string, field: "dose" | "route" | "frequency" | "durationDays" | "quantity" | "instructions", value: string) {
    setItems(current => current.map(item => {
      if (item.key !== key) return item;
      if (field === "durationDays") return { ...item, durationDays: value === "" ? 0 : Number(value) };
      if (field === "quantity") return { ...item, quantity: value === "" ? 0 : Number(value) };
      if (field === "instructions") return { ...item, instructions: value.trim() || null };
      return { ...item, [field]: value };
    }));
  }

  async function refreshPrescriptions() {
    if (!canRead) return;
    setLoading(true);
    setLoadError("");
    try {
      setPrescriptions(await listOpdPrescriptionsForEncounter(baseUrl, accessToken, tenantId, hospitalId, encounter.id));
    } catch (reason) {
      setLoadError(messageFor(reason));
    } finally {
      setLoading(false);
    }
  }

  async function saveDraft() {
    if (!canManage || !canCreateDraft || items.length < 1 || busy) return;
    if (items.some(item => !item.dose.trim() || !item.route.trim() || !item.frequency.trim() ||
        !Number.isInteger(item.durationDays) || item.durationDays < 1 ||
        !Number.isFinite(item.quantity) || item.quantity <= 0)) {
      setError("Complete every prescription line before saving.");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        items: items.map(item => ({
          medicationCatalogueItemId: item.medicationCatalogueItemId,
          dose: item.dose,
          route: item.route,
          frequency: item.frequency,
          durationDays: item.durationDays,
          quantity: item.quantity,
          instructions: item.instructions
        }))
      };
      const saved = selectedPrescription?.status === "Draft"
        ? await updateOpdPrescriptionDraft(baseUrl, accessToken, tenantId, hospitalId, selectedPrescription.id, payload)
        : await createOpdPrescriptionDraft(baseUrl, accessToken, tenantId, hospitalId, {
            encounterId: encounter.id,
            reissueOfPrescriptionId,
            ...payload
          });
      setSelectedPrescription(saved);
      setReissueOfPrescriptionId(saved.reissueOfPrescriptionId);
      setSuccess(selectedPrescription ? "Prescription draft updated. It remains unsigned." : "Prescription draft saved. It remains unsigned until the authorized prescriber signs it.");
      if (canRead) await refreshPrescriptions();
    } catch (reason) {
      setError(messageFor(reason));
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function signDraft() {
    if (!selectedPrescription || selectedPrescription.status !== "Draft" || !canSign || busy) return;
    if (encounter.status !== "Signed" && encounter.status !== "Closed") {
      setError("Sign the OPD encounter before signing its prescription. The prescription draft can remain saved.");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      const signed = await signOpdPrescription(baseUrl, accessToken, tenantId, hospitalId, selectedPrescription.id);
      setSelectedPrescription(signed);
      setSuccess("Prescription signed. A pending pharmacy hand-off was created; this does not confirm acknowledgement or dispensing.");
      if (canRead) await refreshPrescriptions();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        setError("Signing was denied. Only the original prescriber with an active verified clinician identity, current credential, assignment and prescription-signing privilege can sign. The draft remains unsigned.");
      } else if (reason instanceof ApiError && reason.status === 409 && encounter.status !== "Signed" && encounter.status !== "Closed") {
        setError("The OPD encounter must be signed before this prescription can be signed. The draft remains saved.");
      } else {
        setError(messageFor(reason));
      }
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function cancelSignedPrescription() {
    if (!selectedPrescription || selectedPrescription.status !== "Signed" || !canCancel || busy) return;
    if (!cancelReason.trim()) {
      setError("Enter a cancellation reason before cancelling this signed prescription.");
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setSuccess("");
    try {
      const cancelled = await cancelOpdPrescription(baseUrl, accessToken, tenantId, hospitalId, selectedPrescription.id, { reason: cancelReason.trim() });
      setSelectedPrescription(cancelled);
      setSuccess("Prescription cancelled with an attributed reason. A pending cancellation hand-off was created; dispensing status is not available here.");
      if (canRead) await refreshPrescriptions();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 403) {
        setError("Cancellation was denied. An active verified clinician identity and prescription-cancellation privilege are required. The signed prescription was not changed.");
      } else {
        setError(messageFor(reason));
      }
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }

  const canEditSelectedDraft = selectedPrescription?.status === "Draft" && canManage;
  const displayPrescription = selectedPrescription;

  if (!(canRead || canManage || canSign || canCancel)) return null;

  return (
    <section className="search-panel prescription-workspace" aria-labelledby="prescription-workspace-heading">
      <div className="prescription-workspace-heading">
        <div>
          <label>OPD PRESCRIPTION</label>
          <h4 id="prescription-workspace-heading">Medication orders</h4>
          <p className="helper-text">Select items from this hospital's medication catalogue and enter the prescription details. The workspace does not provide dosing or treatment recommendations.</p>
        </div>
        {canCreateDraft && canManage && <button type="button" className="clinical-secondary" onClick={beginNewDraft} disabled={busy}>New draft</button>}
      </div>

      {canRead && <div className="prescription-list" aria-label="Prescriptions for this encounter">
        <div className="prescription-list-heading">
          <strong>Prescription history</strong>
          <button type="button" className="clinical-secondary" onClick={refreshPrescriptions} disabled={loading || busy}>Refresh</button>
        </div>
        {loading && <p className="inline-status" role="status">Loading encounter prescriptions…</p>}
        {loadError && <p className="inline-error" role="alert">{loadError}</p>}
        {!loading && prescriptions.length === 0 && <p className="inline-status">No prescriptions have been created for this encounter.</p>}
        {prescriptions.map(value => (
          <article className="prescription-history-item" key={value.id}>
            <div>
              <strong>{value.prescriptionNumber}</strong>
              <span className={`prescription-status prescription-status-${value.status.toLowerCase()}`}>{value.status}</span>
              <small>{new Date(value.createdAtUtc).toLocaleString()} · {value.items.length} item(s)</small>
            </div>
            <button type="button" className="clinical-secondary" onClick={() => selectDraft(value)} disabled={busy || (value.status !== "Draft" && value.status !== "Signed" && value.status !== "Cancelled")}>Open</button>
          </article>
        ))}
      </div>}

      {canCreateDraft && canManage && !canReadCatalogue && (
        <p className="inline-status">A medication catalogue read permission is required before you can compose a prescription. Ask a tenant administrator to configure the hospital role.</p>
      )}

      {canCreateDraft && canManage && canReadCatalogue && (canEditSelectedDraft || !displayPrescription) && (
        <div className="prescription-editor">
          <h5>{reissueOfPrescriptionId ? "Replacement draft" : selectedPrescription ? "Edit unsigned draft" : "New prescription draft"}</h5>
          {reissueOfPrescriptionId && <p className="inline-status">This draft will retain its link to the cancelled prescription that it replaces.</p>}
          <div className="prescription-catalogue-search">
            <label htmlFor="prescription-catalogue-search">Search this hospital's medication catalogue</label>
            <div className="prescription-catalogue-search-row">
              <input id="prescription-catalogue-search" value={catalogueSearch} onChange={event => setCatalogueSearch(event.target.value)} maxLength={100} placeholder="Search by name or catalogue code" />
              <button type="button" className="clinical-secondary" disabled={catalogueLoading || busy} onClick={async () => {
                setCatalogueLoading(true);
                setCatalogueError("");
                try {
                  const page = await listMedicationCatalogue(baseUrl, accessToken, tenantId, hospitalId, catalogueSearch, 1, 100);
                  setCatalogue(page.items.filter(item => item.isActive));
                } catch (reason) {
                  setCatalogueError(messageFor(reason));
                } finally {
                  setCatalogueLoading(false);
                }
              }}>{catalogueLoading ? "Searching…" : "Search"}</button>
            </div>
            {catalogueError && <p className="inline-error" role="alert">{catalogueError}</p>}
            {newMedNotice && <p className="registration-success" role="status">{newMedNotice}</p>}
            {canManageCatalogue && (
              <details className="billing-catalogue" open={catalogue.length === 0}>
                <summary>Add medicine to hospital catalogue</summary>
                <div className="prescription-line-editor">
                  <div><label htmlFor="med-cat-code">Code *</label><input id="med-cat-code" value={newMedCode} onChange={e => setNewMedCode(e.target.value)} maxLength={40} placeholder="e.g. PCM-500" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-display">Display name *</label><input id="med-cat-display" value={newMedDisplayName} onChange={e => setNewMedDisplayName(e.target.value)} maxLength={160} placeholder="e.g. Paracetamol 500mg" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-generic">Generic name *</label><input id="med-cat-generic" value={newMedGenericName} onChange={e => setNewMedGenericName(e.target.value)} maxLength={160} placeholder="e.g. Paracetamol" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-brand">Brand name (optional)</label><input id="med-cat-brand" value={newMedBrandName} onChange={e => setNewMedBrandName(e.target.value)} maxLength={160} placeholder="e.g. Dolo / Crocin" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-form">Dosage form *</label><input id="med-cat-form" value={newMedDosageForm} onChange={e => setNewMedDosageForm(e.target.value)} maxLength={80} placeholder="e.g. Tablet" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-strength">Strength *</label><input id="med-cat-strength" value={newMedStrength} onChange={e => setNewMedStrength(e.target.value)} maxLength={80} placeholder="e.g. 500 mg" disabled={busy || catalogueLoading} /></div>
                  <div><label htmlFor="med-cat-route">Default route *</label><input id="med-cat-route" value={newMedDefaultRoute} onChange={e => setNewMedDefaultRoute(e.target.value)} maxLength={80} placeholder="e.g. Oral" disabled={busy || catalogueLoading} /></div>
                </div>
                <div className="clinical-actions">
                  <button type="button" className="clinical-secondary" disabled={busy || catalogueLoading || !newMedCode.trim() || !newMedDisplayName.trim() || !newMedGenericName.trim() || !newMedDosageForm.trim() || !newMedStrength.trim() || !newMedDefaultRoute.trim()} onClick={async () => {
                    setCatalogueLoading(true);
                    setCatalogueError("");
                    setNewMedNotice("");
                    try {
                      const created = await createMedicationCatalogueItem(baseUrl, accessToken, tenantId, hospitalId, {
                        code: newMedCode.trim(),
                        displayName: newMedDisplayName.trim(),
                        genericName: newMedGenericName.trim(),
                        brandName: newMedBrandName.trim() || null,
                        dosageForm: newMedDosageForm.trim(),
                        strength: newMedStrength.trim(),
                        defaultRoute: newMedDefaultRoute.trim()
                      });
                      setCatalogue(current => [created, ...current.filter(item => item.id !== created.id)]);
                      setCatalogueItemId(created.id);
                      setRoute(created.defaultRoute);
                      setNewMedCode("");
                      setNewMedDisplayName("");
                      setNewMedGenericName("");
                      setNewMedBrandName("");
                      setNewMedStrength("");
                      setNewMedNotice(`Added ${created.displayName} to this hospital's catalogue and selected it.`);
                    } catch (reason) {
                      setCatalogueError(messageFor(reason));
                    } finally {
                      setCatalogueLoading(false);
                    }
                  }}>Save medicine to catalogue</button>
                </div>
              </details>
            )}
          </div>
          <div className="prescription-line-editor">
            <div>
              <label htmlFor="prescription-medication">Medication catalogue item</label>
              <select id="prescription-medication" value={catalogueItemId} onChange={event => setCatalogueItemId(event.target.value)} disabled={catalogueLoading || busy}>
                <option value="">Choose a hospital catalogue item</option>
                {catalogue.map(item => <option key={item.id} value={item.id}>{item.displayName} · {item.strength} · {item.code}</option>)}
              </select>
              {selectedCatalogueItem && <small>{selectedCatalogueItem.genericName}{selectedCatalogueItem.brandName ? ` · ${selectedCatalogueItem.brandName}` : ""} · {selectedCatalogueItem.dosageForm}</small>}
            </div>
            <div><label htmlFor="prescription-dose">Dose (clinician entered)</label><input id="prescription-dose" value={dose} onChange={event => setDose(event.target.value)} maxLength={120} placeholder="Enter dose" disabled={busy} /></div>
            <div><label htmlFor="prescription-route">Route (clinician entered)</label><input id="prescription-route" value={route} onChange={event => setRoute(event.target.value)} maxLength={80} placeholder="Enter route" disabled={busy} /></div>
            <div><label htmlFor="prescription-frequency">Frequency (clinician entered)</label><input id="prescription-frequency" value={frequency} onChange={event => setFrequency(event.target.value)} maxLength={120} placeholder="Enter frequency" disabled={busy} /></div>
            <div><label htmlFor="prescription-duration">Duration (days)</label><input id="prescription-duration" type="number" min={1} max={365} step={1} value={durationDays} onChange={event => setDurationDays(event.target.value)} placeholder="Days" disabled={busy} /></div>
            <div><label htmlFor="prescription-quantity">Quantity</label><input id="prescription-quantity" type="number" min={0.01} step="any" value={quantity} onChange={event => setQuantity(event.target.value)} placeholder="Enter quantity" disabled={busy} /></div>
            <div className="prescription-instructions"><label htmlFor="prescription-instructions">Instructions (optional)</label><textarea id="prescription-instructions" rows={2} maxLength={1000} value={instructions} onChange={event => setInstructions(event.target.value)} placeholder="Optional clinician-entered instructions" disabled={busy} /></div>
          </div>
          <div className="clinical-actions">
            <button type="button" className="clinical-secondary" onClick={addLine} disabled={busy || !selectedCatalogueItem || items.length >= 20}>Add medication line</button>
          </div>
          <div className="prescription-draft-lines">
            <strong>Draft lines ({items.length}/20)</strong>
            {items.length === 0 && <p className="inline-status">No medication lines have been added.</p>}
            {items.map(item => {
              const medication = catalogue.find(value => value.id === item.medicationCatalogueItemId);
              return (
                <article className="prescription-draft-line" key={item.key}>
                  <div className="prescription-draft-line-heading">
                    <strong>{medication?.displayName ?? item.medicationCatalogueItemId}</strong>
                    <button type="button" className="queue-action-danger" onClick={() => removeLine(item.key)} disabled={busy}>Remove</button>
                  </div>
                  <div className="prescription-draft-line-grid">
                    <label>Dose<input value={item.dose} onChange={event => updateLine(item.key, "dose", event.target.value)} maxLength={120} disabled={busy}/></label>
                    <label>Route<input value={item.route} onChange={event => updateLine(item.key, "route", event.target.value)} maxLength={80} disabled={busy}/></label>
                    <label>Frequency<input value={item.frequency} onChange={event => updateLine(item.key, "frequency", event.target.value)} maxLength={120} disabled={busy}/></label>
                    <label>Duration (days)<input type="number" min={1} max={365} value={item.durationDays || ""} onChange={event => updateLine(item.key, "durationDays", event.target.value)} disabled={busy}/></label>
                    <label>Quantity<input type="number" min={0.01} step="any" value={item.quantity || ""} onChange={event => updateLine(item.key, "quantity", event.target.value)} disabled={busy}/></label>
                    <label className="prescription-instructions">Instructions<textarea rows={2} value={item.instructions ?? ""} onChange={event => updateLine(item.key, "instructions", event.target.value)} maxLength={1000} disabled={busy}/></label>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="clinical-actions">
            <button type="button" onClick={saveDraft} disabled={busy || items.length === 0}>{busy ? "Saving…" : selectedPrescription ? "Save draft changes" : "Save prescription draft"}</button>
            {selectedPrescription?.status === "Draft" && canSign && (
              <button type="button" className="clinical-secondary" onClick={signDraft} disabled={busy || (encounter.status !== "Signed" && encounter.status !== "Closed")}>Review and sign prescription</button>
            )}
          </div>
          {selectedPrescription?.status === "Draft" && canSign && encounter.status !== "Signed" && encounter.status !== "Closed" &&
            <p className="inline-status">The OPD encounter must be signed before its prescription can be signed. You can save this draft now and return to sign it later.</p>}
        </div>
      )}

      {selectedPrescription?.status === "Draft" && !canManage && (
        <div className="prescription-signed-panel">
          <h5>{selectedPrescription.prescriptionNumber} · Draft (read-only)</h5>
          <p className="inline-status">This draft is read-only for the current membership. Only its original prescriber with prescription-manage permission can edit it.</p>
          <PrescriptionItemList items={selectedPrescription.items} />
          <div style={{ marginTop: 10 }}>
            <button type="button" className="clinical-secondary" onClick={() => {
              const html = buildPrescriptionHtml({
                hospitalName: "HeapCare Hospital",
                doctorName: selectedPrescription.prescriberSubject || "Prescribing Clinician",
                date: selectedPrescription.signedAtUtc ? new Date(selectedPrescription.signedAtUtc).toLocaleString("en-IN") : new Date().toLocaleDateString("en-IN"),
                patientName: `Patient (${encounter.patientId.slice(0, 8)})`,
                diagnosis: encounter.assessment || undefined,
                notes: encounter.plan || undefined,
                lines: selectedPrescription.items.map(item => ({
                  medicineName: item.medicationDisplayName,
                  dosage: item.dose,
                  frequency: item.frequency,
                  duration: `${item.durationDays} day(s)`,
                  instructions: item.instructions || undefined
                }))
              });
              openPrintableHtmlWindow(html);
            }}>Print / PDF Rx</button>
          </div>
        </div>
      )}

      {selectedPrescription?.status === "Signed" && (
        <div className="prescription-signed-panel">
          <h5>{selectedPrescription.prescriptionNumber} · Signed</h5>
          <p className="helper-text">The signed prescription is immutable. Corrections require cancellation and a linked replacement draft.</p>
          {selectedPrescription.signedAtUtc && <p className="inline-status">Signed {new Date(selectedPrescription.signedAtUtc).toLocaleString()}.</p>}
          <PrescriptionItemList items={selectedPrescription.items} />
          <div style={{ marginTop: 10 }}>
            <button type="button" className="clinical-secondary" onClick={() => {
              const html = buildPrescriptionHtml({
                hospitalName: "HeapCare Hospital",
                doctorName: selectedPrescription.prescriberSubject || "Prescribing Clinician",
                date: selectedPrescription.signedAtUtc ? new Date(selectedPrescription.signedAtUtc).toLocaleString("en-IN") : new Date().toLocaleDateString("en-IN"),
                patientName: `Patient (${encounter.patientId.slice(0, 8)})`,
                diagnosis: encounter.assessment || undefined,
                notes: encounter.plan || undefined,
                lines: selectedPrescription.items.map(item => ({
                  medicineName: item.medicationDisplayName,
                  dosage: item.dose,
                  frequency: item.frequency,
                  duration: `${item.durationDays} day(s)`,
                  instructions: item.instructions || undefined
                }))
              });
              openPrintableHtmlWindow(html);
            }}>Print / PDF Rx</button>
          </div>
          {canCancel && <div className="prescription-cancel-controls">
            <label htmlFor="prescription-cancel-reason">Cancellation reason (required)</label>
            <textarea id="prescription-cancel-reason" rows={2} maxLength={250} value={cancelReason} onChange={event => setCancelReason(event.target.value)} disabled={busy} />
            <button type="button" className="queue-action-danger" onClick={cancelSignedPrescription} disabled={busy || !cancelReason.trim()}>{busy ? "Cancelling…" : "Cancel signed prescription"}</button>
          </div>}
        </div>
      )}

      {selectedPrescription?.status === "Cancelled" && (
        <div className="prescription-cancelled-panel">
          <h5>{selectedPrescription.prescriptionNumber} · Cancelled</h5>
          <p className="helper-text">This signed record remains in the encounter history. A replacement is a new draft linked to this cancelled prescription.</p>
          {selectedPrescription.cancellationReason && <p className="inline-status">Reason: {selectedPrescription.cancellationReason}</p>}
          <PrescriptionItemList items={selectedPrescription.items} />
          <div style={{ marginTop: 10 }}>
            <button type="button" className="clinical-secondary" onClick={() => {
              const html = buildPrescriptionHtml({
                hospitalName: "HeapCare Hospital",
                doctorName: selectedPrescription.prescriberSubject || "Prescribing Clinician",
                date: selectedPrescription.signedAtUtc ? new Date(selectedPrescription.signedAtUtc).toLocaleString("en-IN") : new Date().toLocaleDateString("en-IN"),
                patientName: `Patient (${encounter.patientId.slice(0, 8)})`,
                diagnosis: encounter.assessment || undefined,
                notes: encounter.plan || undefined,
                lines: selectedPrescription.items.map(item => ({
                  medicineName: item.medicationDisplayName,
                  dosage: item.dose,
                  frequency: item.frequency,
                  duration: `${item.durationDays} day(s)`,
                  instructions: item.instructions || undefined
                }))
              });
              openPrintableHtmlWindow(html);
            }}>Print / PDF Rx</button>
          </div>
          {canCreateDraft && <button type="button" className="clinical-secondary" onClick={() => prepareReplacement(selectedPrescription)} disabled={busy}>Prepare linked replacement draft</button>}
        </div>
      )}

      {(displayPrescription?.pharmacyHandoffs ?? []).length > 0 && (
        <div className="prescription-handoff-list">
          <strong>Pharmacy hand-off events</strong>
          {(displayPrescription?.pharmacyHandoffs ?? []).map(event => (
            <div className="prescription-handoff-item" key={event.id}>
              <span>{event.eventType}</span>
              <span className="prescription-status">{event.status}</span>
              <small>{new Date(event.createdAtUtc).toLocaleString()}</small>
              {event.acknowledgedAtUtc && <small>Acknowledged {new Date(event.acknowledgedAtUtc).toLocaleString()}</small>}
            </div>
          ))}
          <p className="helper-text">A pending hand-off confirms only that the event was queued. It does not confirm pharmacy acknowledgement, dispensing, stock update or medication administration.</p>
        </div>
      )}

      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
    </section>
  );
}
