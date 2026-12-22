import { useEffect, useState } from "react";
import {
  getHospitalKpis,
  listDocumentTemplates,
  listGlJournals,
  listInsuranceClaims,
  listQualityIndicators,
  listSafetyEvents,
  type DocumentTemplateDto,
  type GlJournalEntryDto,
  type HospitalKpiSummaryDto,
  type InsuranceClaimDto,
  type QualityIndicatorDto,
  type SafetyEventDto
} from "../../api/heapcare";

interface Wave3OperationsWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function Wave3OperationsWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: Wave3OperationsWorkspaceProps) {
  const canInsurance = permissions.includes("insurance.claim.manage");
  const canAccounting = permissions.includes("accounting.ledger.manage");
  const canQuality = permissions.includes("quality.nabh.manage");
  const canSafety = permissions.includes("safety.incident.manage");
  const canKpi = permissions.includes("analytics.kpi.read");
  const canDocs = permissions.includes("document.template.manage");

  const [claims, setClaims] = useState<InsuranceClaimDto[]>([]);
  const [journals, setJournals] = useState<GlJournalEntryDto[]>([]);
  const [indicators, setIndicators] = useState<QualityIndicatorDto[]>([]);
  const [safety, setSafety] = useState<SafetyEventDto[]>([]);
  const [kpis, setKpis] = useState<HospitalKpiSummaryDto | null>(null);
  const [templates, setTemplates] = useState<DocumentTemplateDto[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const jobs: Array<Promise<void>> = [];
    if (canInsurance && hospitalId) jobs.push(listInsuranceClaims(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setClaims(d); }));
    if (canAccounting && hospitalId) jobs.push(listGlJournals(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setJournals(d); }));
    if (canQuality && hospitalId) jobs.push(listQualityIndicators(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setIndicators(d); }));
    if (canSafety && hospitalId) jobs.push(listSafetyEvents(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setSafety(d); }));
    if (canKpi && hospitalId) jobs.push(getHospitalKpis(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setKpis(d); }));
    if (canDocs) jobs.push(listDocumentTemplates(baseUrl, accessToken, tenantId).then(d => { if (active) setTemplates(d); }));
    Promise.all(jobs).catch(err => { if (active) setError(err instanceof Error ? err.message : "Failed to load enterprise operations."); });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canInsurance, canAccounting, canQuality, canSafety, canKpi, canDocs]);

  return (
    <section className="section" id="enterprise-ops" aria-labelledby="enterprise-ops-title">
      <div className="section-heading">
        <div>
          <label>M18 / M19 / M26 / M27 / M28 / M29 / M33 / M34 / M35</label>
          <h2 id="enterprise-ops-title">Finance, quality, safety, analytics &amp; templates</h2>
          <p className="helper-text">Hospital-scoped Insurance/TPA, GL Journals, NABH Quality, Patient Safety, KPIs, and versioned Document Templates.</p>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="clinical-note-grid">
        {canKpi && kpis && (
          <article className="panel">
            <h3>Hospital KPI summary</h3>
            <p>Patients: {kpis.registeredPatients} · Active IPD: {kpis.activeAdmissions} · Open Labs: {kpis.openLabOrders} · Pending Claims: {kpis.pendingInsuranceClaims} · Open Safety: {kpis.openSafetyEvents}</p>
          </article>
        )}
        {canInsurance && (
          <article className="panel">
            <h3>Insurance &amp; TPA claims ({claims.length})</h3>
            <ul>{claims.map(c => <li key={c.id}><strong>{c.payerName}</strong> ({c.schemeType}) — {c.status} · ₹{c.claimedAmount}</li>)}</ul>
          </article>
        )}
        {canAccounting && (
          <article className="panel">
            <h3>GL journal entries ({journals.length})</h3>
            <ul>{journals.map(j => <li key={j.id}><strong>{j.journalNumber}</strong> Acct {j.accountCode} · ₹{j.debitAmount}</li>)}</ul>
          </article>
        )}
        {canQuality && (
          <article className="panel">
            <h3>NABH quality indicators ({indicators.length})</h3>
            <ul>{indicators.map(q => <li key={q.id}><strong>{q.standardCode}</strong> {q.indicatorName}: {q.compliancePercent}%</li>)}</ul>
          </article>
        )}
        {canSafety && (
          <article className="panel">
            <h3>Patient safety &amp; infection events ({safety.length})</h3>
            <ul>{safety.map(s => <li key={s.id}><strong>{s.category}</strong> [{s.severity}] — {s.status}</li>)}</ul>
          </article>
        )}
        {canDocs && (
          <article className="panel">
            <h3>Document templates ({templates.length})</h3>
            <ul>{templates.map(t => <li key={t.id}><strong>{t.templateCode}</strong> v{t.versionNumber} ({t.locale})</li>)}</ul>
          </article>
        )}
      </div>
    </section>
  );
}
