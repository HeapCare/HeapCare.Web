import { useEffect, useState } from "react";
import { buildLabReportHtml, openPrintableHtmlWindow } from "../../utils/brandedPdf";
import { LabTrendCard } from "./LabTrendCard";
import {
  completeOtChecklist,
  listBloodBankUnits,
  listEmergencyVisits,
  listIcuStays,
  listImagingOrders,
  listLabOrders,
  listOtBookings,
  listSpecialtySessions,
  type BloodBankUnitDto,
  type EmergencyVisitDto,
  type IcuStayDto,
  type ImagingOrderDto,
  type LabOrderDto,
  type OtBookingDto,
  type SpecialtySessionDto
} from "../../api/heapcare";

interface DiagnosticsAcuteWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function DiagnosticsAcuteWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: DiagnosticsAcuteWorkspaceProps) {
  const canLis = permissions.includes("lis.order.read") || permissions.includes("lis.order.manage");
  const canRis = permissions.includes("ris.order.read") || permissions.includes("ris.order.manage");
  const canBlood = permissions.includes("bloodbank.unit.read") || permissions.includes("bloodbank.unit.manage");
  const canEd = permissions.includes("ed.visit.read") || permissions.includes("ed.visit.manage");
  const canOt = permissions.includes("ot.surgery.read") || permissions.includes("ot.surgery.manage");
  const canOtManage = permissions.includes("ot.surgery.manage");
  const canIcu = permissions.includes("icu.stay.read") || permissions.includes("icu.stay.manage");
  const canSpec = permissions.includes("specialty.session.read") || permissions.includes("specialty.session.manage");

  const [labs, setLabs] = useState<LabOrderDto[]>([]);
  const [imgs, setImgs] = useState<ImagingOrderDto[]>([]);
  const [units, setUnits] = useState<BloodBankUnitDto[]>([]);
  const [eds, setEds] = useState<EmergencyVisitDto[]>([]);
  const [ots, setOts] = useState<OtBookingDto[]>([]);
  const [icus, setIcus] = useState<IcuStayDto[]>([]);
  const [specs, setSpecs] = useState<SpecialtySessionDto[]>([]);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!hospitalId) return;
    let active = true;
    const jobs: Array<Promise<void>> = [];
    if (canLis) jobs.push(listLabOrders(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setLabs(d); }));
    if (canRis) jobs.push(listImagingOrders(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setImgs(d); }));
    if (canBlood) jobs.push(listBloodBankUnits(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setUnits(d); }));
    if (canEd) jobs.push(listEmergencyVisits(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setEds(d); }));
    if (canOt) jobs.push(listOtBookings(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setOts(d); }));
    if (canIcu) jobs.push(listIcuStays(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setIcus(d); }));
    if (canSpec) jobs.push(listSpecialtySessions(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setSpecs(d); }));
    Promise.all(jobs).catch(err => { if (active) setError(err instanceof Error ? err.message : "Failed to load diagnostics & acute worklist."); });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canLis, canRis, canBlood, canEd, canOt, canIcu, canSpec, reloadKey]);

  return (
    <section className="section" id="diagnostics-acute" aria-labelledby="diag-acute-title">
      <div className="section-heading">
        <div>
          <label>M07 / M10 / M11 / M12 / M13 / M15 / M16</label>
          <h2 id="diag-acute-title">Diagnostics, blood bank &amp; acute care</h2>
          <p className="helper-text">Hospital-scoped LIS, RIS/PACS, Blood Bank crossmatch, ED triage, OT WHO safety checklists, ICU &amp; Specialty care.</p>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}

      {canLis && (
        <div style={{ marginBottom: 14 }}>
          <LabTrendCard
            metricLabel="HbA1c Trend (Sample)"
            unit="%"
            lowRef={4.0}
            highRef={5.6}
            points={[
              { date: "2026-07-01", value: 6.4 },
              { date: "2026-09-01", value: 6.1 },
              { date: "2026-11-01", value: 5.9 },
              { date: "2027-01-01", value: 5.7 },
            ]}
          />
        </div>
      )}

      <div className="clinical-note-grid">
        {canLis && (
          <article className="panel">
            <h3>LIS lab orders ({labs.length})</h3>
            <ul>
              {labs.map(l => (
                <li key={l.id}>
                  <strong>{l.orderNumber}</strong> {l.testName} — {l.status}{" "}
                  <button
                    type="button"
                    className="secondary-action"
                    style={{ marginLeft: 8, padding: "2px 8px", fontSize: 11.5 }}
                    onClick={() => openPrintableHtmlWindow(buildLabReportHtml({
                      hospitalName: "HeapCare Hospital",
                      patientName: "Patient",
                      reportId: l.orderNumber,
                      reportedAt: new Date().toLocaleString("en-IN"),
                      verifiedBy: "Lab Technician",
                      lines: [{ testName: l.testName, value: l.status, flag: "Normal" }]
                    }))}
                  >
                    Print / PDF
                  </button>
                </li>
              ))}
            </ul>
          </article>
        )}
        {canRis && (
          <article className="panel">
            <h3>RIS / PACS orders ({imgs.length})</h3>
            <ul>{imgs.map(i => <li key={i.id}><strong>{i.orderNumber}</strong> {i.modality}: {i.studyDescription} — {i.status}</li>)}</ul>
          </article>
        )}
        {canBlood && (
          <article className="panel">
            <h3>Blood bank units ({units.length})</h3>
            <ul>{units.map(u => <li key={u.id}><strong>{u.unitNumber}</strong> {u.aboGroup}{u.rhFactor} ({u.componentType}) — {u.status}</li>)}</ul>
          </article>
        )}
        {canEd && (
          <article className="panel">
            <h3>Emergency visits ({eds.length})</h3>
            <ul>{eds.map(e => <li key={e.id}><strong>{e.triageAcuity}</strong> {e.chiefComplaint} [{e.status}]</li>)}</ul>
          </article>
        )}
        {canOt && (
          <article className="panel">
            <h3>OT bookings ({ots.length})</h3>
            <ul>
              {ots.map(o => (
                <li key={o.id}>
                  <strong>{o.theatreRoom}</strong> {o.procedureName} — {o.status} {o.whoChecklistCompleted ? "✓ WHO" : ""}
                  {canOtManage && !o.whoChecklistCompleted && (
                    <button type="button" onClick={async () => { await completeOtChecklist(baseUrl, accessToken, tenantId, hospitalId, o.id, "WHO verified"); setReloadKey(k => k + 1); }}>Verify WHO checklist</button>
                  )}
                </li>
              ))}
            </ul>
          </article>
        )}
        {canIcu && (
          <article className="panel">
            <h3>ICU / CCU / HDU stays ({icus.length})</h3>
            <ul>{icus.map(s => <li key={s.id}><strong>{s.unitType} {s.bedCode}</strong> — {s.status} ({s.ventilatorMode ?? "Room air"})</li>)}</ul>
          </article>
        )}
        {canSpec && (
          <article className="panel">
            <h3>Specialty sessions ({specs.length})</h3>
            <ul>{specs.map(s => <li key={s.id}><strong>{s.specialtyType}</strong> — {s.sessionSummary}</li>)}</ul>
          </article>
        )}
      </div>
    </section>
  );
}
