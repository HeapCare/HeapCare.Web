import { useEffect, useState } from "react";
import {
  createDataSubjectRequest,
  listBreakGlassSessions,
  listDataSubjectRequests,
  listFacilityUtilityInspections,
  listTenantEntitlements,
  recordFacilityUtilityInspection,
  startBreakGlassSession,
  type BreakGlassSessionDto,
  type DataSubjectRequestDto,
  type FacilityUtilityInspectionDto,
  type TenantEntitlementDto
} from "../../api/heapcare";

interface GovernanceAndFacilityOpsWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function GovernanceAndFacilityOpsWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: GovernanceAndFacilityOpsWorkspaceProps) {
  const canReadEntitlements = permissions.includes("platform.entitlement.read");
  const canBreakGlass = permissions.includes("security.breakglass.manage");
  const canDsr = permissions.includes("privacy.dsr.manage");
  const canInspect = permissions.includes("facility.read") || permissions.includes("facility.inspection.manage");
  const canManageInspect = permissions.includes("facility.inspection.manage");

  const [entitlements, setEntitlements] = useState<TenantEntitlementDto[]>([]);
  const [breakGlass, setBreakGlass] = useState<BreakGlassSessionDto[]>([]);
  const [dsrs, setDsrs] = useState<DataSubjectRequestDto[]>([]);
  const [inspections, setInspections] = useState<FacilityUtilityInspectionDto[]>([]);
  const [bgReason, setBgReason] = useState("");
  const [dsrDetails, setDsrDetails] = useState("");
  const [inspArea, setInspArea] = useState("");
  const [inspFindings, setInspFindings] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const jobs: Array<Promise<void>> = [];
    if (canReadEntitlements) {
      jobs.push(listTenantEntitlements(baseUrl, accessToken, tenantId).then(d => { if (active) setEntitlements(d); }));
    }
    if (canBreakGlass) {
      jobs.push(listBreakGlassSessions(baseUrl, accessToken, tenantId).then(d => { if (active) setBreakGlass(d); }));
    }
    if (canDsr) {
      jobs.push(listDataSubjectRequests(baseUrl, accessToken, tenantId).then(d => { if (active) setDsrs(d); }));
    }
    if (canInspect && hospitalId) {
      jobs.push(listFacilityUtilityInspections(baseUrl, accessToken, tenantId, hospitalId).then(d => { if (active) setInspections(d); }));
    }
    Promise.all(jobs).catch(err => {
      if (active) setError(err instanceof Error ? err.message : "Failed to load governance data.");
    });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canReadEntitlements, canBreakGlass, canDsr, canInspect, reloadKey]);

  return (
    <section className="section" id="governance" aria-labelledby="governance-title">
      <div className="section-heading">
        <div>
          <label>M01 / M02 / M31 / M32 / M21 GOVERNANCE &amp; FACILITY OPS</label>
          <h2 id="governance-title">Governance, security, privacy &amp; facility inspections</h2>
          <p className="helper-text">Restricted modules (M22, M23, M38, M39) stay disabled until explicit activation-gate approval.</p>
        </div>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      <div className="clinical-note-grid">
        {canReadEntitlements && (
          <article className="panel">
            <h3>Module entitlements ({entitlements.length})</h3>
            <ul>{entitlements.map(e => <li key={e.id}><strong>{e.moduleCode}</strong>: {e.isEnabled ? "Enabled" : "Disabled"} ({e.activationGateStatus})</li>)}</ul>
          </article>
        )}

        {canBreakGlass && (
          <article className="panel">
            <h3>Break-glass access ({breakGlass.length})</h3>
            <ul>{breakGlass.map(b => <li key={b.id}>{b.status} — {b.justification}</li>)}</ul>
            <form onSubmit={async e => { e.preventDefault(); if (!bgReason.trim()) return; await startBreakGlassSession(baseUrl, accessToken, tenantId, { hospitalId: hospitalId || null, justification: bgReason.trim(), durationMinutes: 30 }); setBgReason(""); setNotice("Break-glass session recorded."); setReloadKey(k => k + 1); }}>
              <input aria-label="Break-glass justification" placeholder="Emergency justification" value={bgReason} onChange={e => setBgReason(e.target.value)} />
              <button type="submit" disabled={!bgReason.trim()}>Start break-glass</button>
            </form>
          </article>
        )}

        {canDsr && (
          <article className="panel">
            <h3>DPDP data subject requests ({dsrs.length})</h3>
            <ul>{dsrs.map(d => <li key={d.id}><strong>{d.requestType}</strong> [{d.status}] — {d.details}</li>)}</ul>
            <form onSubmit={async e => { e.preventDefault(); if (!dsrDetails.trim()) return; await createDataSubjectRequest(baseUrl, accessToken, tenantId, { requestType: "Access", details: dsrDetails.trim() }); setDsrDetails(""); setNotice("Data subject request logged."); setReloadKey(k => k + 1); }}>
              <input aria-label="DSR details" placeholder="Data subject request details" value={dsrDetails} onChange={e => setDsrDetails(e.target.value)} />
              <button type="submit" disabled={!dsrDetails.trim()}>Log DSR</button>
            </form>
          </article>
        )}

        {canInspect && (
          <article className="panel">
            <h3>Utility &amp; safety inspections ({inspections.length})</h3>
            <ul>{inspections.map(i => <li key={i.id}><strong>{i.utilityType}</strong> ({i.areaName}): {i.status} — {i.findings}</li>)}</ul>
            {canManageInspect && hospitalId && (
              <form onSubmit={async e => { e.preventDefault(); if (!inspArea.trim() || !inspFindings.trim()) return; await recordFacilityUtilityInspection(baseUrl, accessToken, tenantId, hospitalId, { utilityType: "MedicalGas", areaName: inspArea.trim(), status: "Pass", findings: inspFindings.trim() }); setInspArea(""); setInspFindings(""); setNotice("Utility inspection recorded."); setReloadKey(k => k + 1); }}>
                <input aria-label="Inspection area" placeholder="Area (e.g., ICU Wing A)" value={inspArea} onChange={e => setInspArea(e.target.value)} />
                <input aria-label="Inspection findings" placeholder="Findings" value={inspFindings} onChange={e => setInspFindings(e.target.value)} />
                <button type="submit" disabled={!inspArea.trim() || !inspFindings.trim()}>Record inspection</button>
              </form>
            )}
          </article>
        )}
      </div>
    </section>
  );
}
