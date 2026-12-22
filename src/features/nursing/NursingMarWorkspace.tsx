import { useEffect, useState } from "react";
import {
  acknowledgeNursingShiftHandover,
  createNursingAssessment,
  createNursingCarePlan,
  createNursingFlowsheet,
  createNursingShiftHandover,
  createNursingTask,
  getNursingWorkspace,
  listNursingCensus,
  recordNursingMar,
  transitionNursingTask,
  type NursingCensusItem,
  type NursingWorkspaceDto
} from "../../api/heapcare";

interface NursingMarWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function NursingMarWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: NursingMarWorkspaceProps) {
  const canRead = permissions.includes("nursing.care.read");
  const canManageCare = permissions.includes("nursing.care.manage");
  const canManageMar = permissions.includes("nursing.mar.manage");

  const [census, setCensus] = useState<NursingCensusItem[]>([]);
  const [selectedAdmissionId, setSelectedAdmissionId] = useState<string>("");
  const [workspace, setWorkspace] = useState<NursingWorkspaceDto | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Forms
  const [assessNotes, setAssessNotes] = useState("");
  const [painScore, setPainScore] = useState("2");
  const [careFocus, setCareFocus] = useState("");
  const [careGoal, setCareGoal] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [tempC, setTempC] = useState("37.0");
  const [spo2, setSpo2] = useState("98");
  const [sbarSituation, setSbarSituation] = useState("");
  const [marOrderRef, setMarOrderRef] = useState("ORD-001");
  const [marMedName, setMarMedName] = useState("");
  const [marDose, setMarDose] = useState("500mg");
  const [marSlot, setMarSlot] = useState("08:00");
  const [marIdentityConfirmed, setMarIdentityConfirmed] = useState(false);

  useEffect(() => {
    if (!canRead || !hospitalId) return;
    let active = true;
    listNursingCensus(baseUrl, accessToken, tenantId, hospitalId)
      .then(res => {
        if (!active) return;
        const items = res.items ?? [];
        setCensus(items);
        if (items.length > 0 && !selectedAdmissionId) {
          setSelectedAdmissionId(items[0].admissionId);
        }
        setError("");
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load nursing census.");
      });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canRead]);

  useEffect(() => {
    if (!canRead || !hospitalId || !selectedAdmissionId) return;
    let active = true;
    getNursingWorkspace(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId)
      .then(ws => {
        if (!active) return;
        setWorkspace(ws);
        setError("");
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load nursing workspace.");
      });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, canRead, reloadKey]);

  if (!canRead) return null;

  async function runSubmit(fn: () => Promise<unknown>, successMsg: string) {
    if (!selectedAdmissionId || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(successMsg);
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Nursing operation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section" id="nursing" aria-labelledby="nursing-mar-title">
      <div className="section-heading">
        <div>
          <label>M09 NURSING &amp; BEDSIDE MAR</label>
          <h2 id="nursing-mar-title">Nursing care, flowsheets, handover &amp; MAR</h2>
          <p className="helper-text">Medication administration (MAR) is strictly separated from pharmacy dispensing and requires patient identity confirmation.</p>
        </div>
        <div>
          <label htmlFor="nursing-admission-select">Active inpatient admission</label>
          <select id="nursing-admission-select" value={selectedAdmissionId} onChange={e => setSelectedAdmissionId(e.target.value)}>
            {census.length === 0 && <option value="">No active admissions</option>}
            {census.map(c => (
              <option key={c.admissionId} value={c.admissionId}>Admission {c.admissionId.slice(0, 8)} (Patient {c.patientId.slice(0, 8)})</option>
            ))}
          </select>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      {workspace && (
        <div className="clinical-note-grid">
          <article className="panel">
            <h3>Assessments ({workspace.assessments.length})</h3>
            <ul>{workspace.assessments.map(a => <li key={a.id}>{a.assessmentType} ({a.shiftName}) · Pain {a.painScore ?? "—"} · Fall {a.fallRiskLevel} · {a.acuityLevel}</li>)}</ul>
            {canManageCare && (
              <form onSubmit={e => { e.preventDefault(); runSubmit(() => createNursingAssessment(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { assessmentType: "Shift", shiftName: "Morning", painScore: Number(painScore) || 0, fallRiskLevel: "Low", acuityLevel: "Moderate", consciousnessLevel: "Alert", notes: assessNotes || null, hasPressureInjuryRisk: false }), "Assessment saved."); setAssessNotes(""); }}>
                <input aria-label="Pain score" type="number" min={0} max={10} value={painScore} onChange={e => setPainScore(e.target.value)} disabled={busy} />
                <input aria-label="Assessment notes" placeholder="Assessment notes" value={assessNotes} onChange={e => setAssessNotes(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy}>Record assessment</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h3>Care plans ({workspace.carePlans.length}) &amp; Tasks ({workspace.tasks.length})</h3>
            <ul>{workspace.carePlans.map(p => <li key={p.id}><strong>{p.problemFocus}</strong> — {p.goalSummary} ({p.status})</li>)}</ul>
            <ul>
              {workspace.tasks.map(t => (
                <li key={t.id}>
                  {t.title} [{t.status}]
                  {canManageCare && t.status === "Scheduled" && (
                    <button type="button" disabled={busy} onClick={() => runSubmit(() => transitionNursingTask(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, t.id, { status: "Escalated", reason: "Ward escalation" }), "Task escalated.")}>Escalate</button>
                  )}
                </li>
              ))}
            </ul>
            {canManageCare && (
              <form onSubmit={e => { e.preventDefault(); if (!careFocus.trim()) return; runSubmit(() => createNursingCarePlan(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { problemFocus: careFocus.trim(), goalSummary: careGoal.trim() || "Monitor", plannedInterventions: "Per protocol" }), "Care plan added."); setCareFocus(""); setCareGoal(""); }}>
                <input aria-label="Care plan focus" placeholder="Care plan problem focus" value={careFocus} onChange={e => setCareFocus(e.target.value)} disabled={busy} />
                <input aria-label="Care plan goal" placeholder="Goal summary" value={careGoal} onChange={e => setCareGoal(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !careFocus.trim()}>Add care plan</button>
              </form>
            )}
            {canManageCare && (
              <form onSubmit={e => { e.preventDefault(); if (!taskTitle.trim()) return; const now = new Date().toISOString(); const due = new Date(Date.now() + 3600_000).toISOString(); runSubmit(() => createNursingTask(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { title: taskTitle.trim(), category: "Vitals", priority: "Routine", scheduledAtUtc: now, dueAtUtc: due }), "Task created."); setTaskTitle(""); }}>
                <input aria-label="Nursing task title" placeholder="New task title" value={taskTitle} onChange={e => setTaskTitle(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !taskTitle.trim()}>Add task</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h3>Flowsheets ({workspace.flowsheets.length}) &amp; SBAR Handover ({workspace.handovers.length})</h3>
            <ul>{workspace.flowsheets.map(f => <li key={f.id}>Temp {f.temperatureC ?? "—"}°C · SpO2 {f.spO2Percent ?? "—"}%</li>)}</ul>
            <ul>
              {workspace.handovers.map(h => (
                <li key={h.id}>
                  {h.fromShift} → {h.toShift}: {h.situation} {h.acknowledgedAtUtc ? "✓ Ack" : ""}
                  {canManageCare && !h.acknowledgedAtUtc && (
                    <button type="button" disabled={busy} onClick={() => runSubmit(() => acknowledgeNursingShiftHandover(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, h.id, "Acknowledged"), "Handover acknowledged.")}>Acknowledge</button>
                  )}
                </li>
              ))}
            </ul>
            {canManageCare && (
              <form onSubmit={e => { e.preventDefault(); runSubmit(() => createNursingFlowsheet(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { recordedAtUtc: new Date().toISOString(), temperatureC: Number(tempC) || null, spO2Percent: Number(spo2) || null, isEscalated: false }), "Flowsheet recorded."); }}>
                <input aria-label="Temperature C" value={tempC} onChange={e => setTempC(e.target.value)} disabled={busy} />
                <input aria-label="SpO2 percent" value={spo2} onChange={e => setSpo2(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy}>Record flowsheet</button>
              </form>
            )}
            {canManageCare && (
              <form onSubmit={e => { e.preventDefault(); if (!sbarSituation.trim()) return; runSubmit(() => createNursingShiftHandover(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { fromShift: "Morning", toShift: "Afternoon", situation: sbarSituation.trim(), background: "Inpatient", assessment: "Stable", recommendation: "Continue monitoring" }), "Shift handover logged."); setSbarSituation(""); }}>
                <input aria-label="SBAR situation" placeholder="SBAR handover situation" value={sbarSituation} onChange={e => setSbarSituation(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !sbarSituation.trim()}>Log SBAR handover</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h3>Bedside MAR ({workspace.marEntries.length})</h3>
            <ul>{workspace.marEntries.map(m => <li key={m.id}><strong>{m.medicationName}</strong> {m.dose} ({m.scheduledSlot}) — {m.status} {m.identityConfirmed ? "✓ ID verified" : ""}</li>)}</ul>
            {canManageMar && (
              <form onSubmit={e => { e.preventDefault(); if (!marMedName.trim() || !marIdentityConfirmed) return; runSubmit(() => recordNursingMar(baseUrl, accessToken, tenantId, hospitalId, selectedAdmissionId, { orderReference: marOrderRef.trim() || "ORD-001", medicationName: marMedName.trim(), dose: marDose.trim() || "1 dose", route: "Oral", scheduledSlot: marSlot.trim() || "08:00", administeredAtUtc: new Date().toISOString(), status: "Given", isPrn: false, isHighAlert: false, identityConfirmed: marIdentityConfirmed }), "MAR administration recorded."); setMarMedName(""); setMarIdentityConfirmed(false); }}>
                <input aria-label="MAR order reference" placeholder="Order ref" value={marOrderRef} onChange={e => setMarOrderRef(e.target.value)} disabled={busy} />
                <input aria-label="MAR medication name" placeholder="Medication name" value={marMedName} onChange={e => setMarMedName(e.target.value)} disabled={busy} />
                <input aria-label="MAR dose" placeholder="Dose" value={marDose} onChange={e => setMarDose(e.target.value)} disabled={busy} />
                <input aria-label="MAR scheduled slot" placeholder="Slot (e.g., 08:00)" value={marSlot} onChange={e => setMarSlot(e.target.value)} disabled={busy} />
                <label>
                  <input type="checkbox" checked={marIdentityConfirmed} onChange={e => setMarIdentityConfirmed(e.target.checked)} disabled={busy} />
                  Confirm patient identity before administration
                </label>
                <button type="submit" disabled={busy || !marMedName.trim() || !marIdentityConfirmed}>Record MAR dose</button>
              </form>
            )}
          </article>
        </div>
      )}
    </section>
  );
}
