import { useEffect, useState } from "react";
import {
  createPatientAllergy,
  createPatientMedicationHistory,
  createPatientProblem,
  getPatientLongitudinalChart,
  type PatientLongitudinalChartDto
} from "../../api/heapcare";

interface PatientChartLongitudinalPanelProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  patientId: string;
  permissions: string[];
}

export function PatientChartLongitudinalPanel({
  baseUrl, accessToken, tenantId, hospitalId, patientId, permissions
}: PatientChartLongitudinalPanelProps) {
  const canRead = permissions.includes("clinical.chart.read");
  const canManage = permissions.includes("clinical.chart.manage");

  const [chart, setChart] = useState<PatientLongitudinalChartDto | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [allergySubstance, setAllergySubstance] = useState("");
  const [allergyReaction, setAllergyReaction] = useState("");
  const [problemNarrative, setProblemNarrative] = useState("");
  const [medName, setMedName] = useState("");
  const [medDose, setMedDose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!canRead || !hospitalId || !patientId) return;
    let active = true;
    getPatientLongitudinalChart(baseUrl, accessToken, tenantId, hospitalId, patientId, categoryFilter || undefined)
      .then(data => {
        if (!active) return;
        setChart(data);
        setError("");
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to load longitudinal patient chart.");
      });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, patientId, canRead, categoryFilter, reloadKey]);

  if (!canRead) return null;

  async function addAllergy(e: React.FormEvent) {
    e.preventDefault();
    if (!allergySubstance.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await createPatientAllergy(baseUrl, accessToken, tenantId, hospitalId, patientId, {
        substance: allergySubstance.trim(),
        category: "Medication",
        reaction: allergyReaction.trim() || undefined,
        severity: "Moderate",
        criticality: "Low",
        verifyNow: true
      });
      setAllergySubstance("");
      setAllergyReaction("");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record allergy.");
    } finally {
      setBusy(false);
    }
  }

  async function addProblem(e: React.FormEvent) {
    e.preventDefault();
    if (!problemNarrative.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await createPatientProblem(baseUrl, accessToken, tenantId, hospitalId, patientId, {
        narrativeDescription: problemNarrative.trim(),
        verificationStatus: "Confirmed",
        terminologyGovernanceStatus: "PendingTerminologyApproval"
      });
      setProblemNarrative("");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record problem narrative.");
    } finally {
      setBusy(false);
    }
  }

  async function addMedication(e: React.FormEvent) {
    e.preventDefault();
    if (!medName.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await createPatientMedicationHistory(baseUrl, accessToken, tenantId, hospitalId, patientId, {
        sourceKind: "HomeMedication",
        medicationName: medName.trim(),
        dose: medDose.trim() || undefined,
        reconciliationStatus: "Verified"
      });
      setMedName("");
      setMedDose("");
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record medication history.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="m08-longitudinal-chart-title">
      <div className="section-heading">
        <div>
          <label>M08 LONGITUDINAL EHR</label>
          <h4 id="m08-longitudinal-chart-title">Longitudinal chart: allergies, problems, medications &amp; vitals</h4>
        </div>
        <div>
          <label htmlFor="m08-category-filter">Filter</label>
          <select id="m08-category-filter" value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}>
            <option value="">All sections</option>
            <option value="allergies">Allergies</option>
            <option value="problems">Problems</option>
            <option value="medications">Medication history</option>
            <option value="admissions">Admissions</option>
            <option value="vitals">Vitals</option>
          </select>
        </div>
      </div>

      {chart?.adr022TerminologyGateNotice && (
        <p className="inline-status" role="note">{chart.adr022TerminologyGateNotice}</p>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}

      {chart && (
        <div className="clinical-note-grid">
          <article className="panel">
            <h5>Allergies ({chart.allergies.length})</h5>
            <ul>
              {chart.allergies.map(a => (
                <li key={a.id}><strong>{a.substance}</strong> ({a.severity} / {a.criticality}) — {a.status}{a.reaction ? `: ${a.reaction}` : ""}</li>
              ))}
            </ul>
            {canManage && (
              <form onSubmit={addAllergy}>
                <input aria-label="Allergy substance" placeholder="Substance (e.g., Penicillin)" value={allergySubstance} onChange={e => setAllergySubstance(e.target.value)} disabled={busy} />
                <input aria-label="Allergy reaction" placeholder="Reaction" value={allergyReaction} onChange={e => setAllergyReaction(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !allergySubstance.trim()}>Add allergy</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h5>Problem list ({chart.problems.length})</h5>
            <ul>
              {chart.problems.map(p => (
                <li key={p.id}><strong>{p.narrativeDescription}</strong> · {p.verificationStatus} · <em>{p.terminologyGovernanceStatus}</em></li>
              ))}
            </ul>
            {canManage && (
              <form onSubmit={addProblem}>
                <input aria-label="Problem narrative" placeholder="Clinical problem narrative (non-coded per ADR-022)" value={problemNarrative} onChange={e => setProblemNarrative(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !problemNarrative.trim()}>Add problem</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h5>Medication history ({chart.medicationHistory.length})</h5>
            <ul>
              {chart.medicationHistory.map(m => (
                <li key={m.id}><strong>{m.medicationName}</strong> {m.dose ?? ""} · {m.sourceKind} ({m.reconciliationStatus})</li>
              ))}
            </ul>
            {canManage && (
              <form onSubmit={addMedication}>
                <input aria-label="Home medication name" placeholder="Medication name" value={medName} onChange={e => setMedName(e.target.value)} disabled={busy} />
                <input aria-label="Home medication dose" placeholder="Dose (e.g., 500mg)" value={medDose} onChange={e => setMedDose(e.target.value)} disabled={busy} />
                <button type="submit" disabled={busy || !medName.trim()}>Record medication</button>
              </form>
            )}
          </article>

          <article className="panel">
            <h5>Admissions ({chart.admissions.length}) &amp; Vitals ({chart.vitals.length})</h5>
            <ul>
              {chart.admissions.map(a => <li key={a.admissionId}>Admission {a.admissionId.slice(0, 8)} — {a.status}</li>)}
              {chart.vitals.map((v, idx) => <li key={idx}>Temp {v.temperatureC ?? "—"}°C · BP {v.systolicBp ?? "—"}/{v.diastolicBp ?? "—"} · SpO2 {v.spO2Percent ?? "—"}%</li>)}
            </ul>
          </article>
        </div>
      )}
    </section>
  );
}
