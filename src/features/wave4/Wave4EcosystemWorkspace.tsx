import { useEffect, useState } from "react";
import { listAppointmentWaitlist, queueInteropMessage, type WaitlistEntryDto } from "../../api/heapcare";

interface Wave4EcosystemWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function Wave4EcosystemWorkspace({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: Wave4EcosystemWorkspaceProps) {
  const canWaitlist = permissions.includes("appointment.waitlist.manage");
  const canInterop = permissions.includes("interop.exchange.manage");
  const [waitlist, setWaitlist] = useState<WaitlistEntryDto[]>([]);
  const [interopRef, setInteropRef] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!canWaitlist || !hospitalId) return;
    let active = true;
    listAppointmentWaitlist(baseUrl, accessToken, tenantId, hospitalId)
      .then(d => { if (active) setWaitlist(d); })
      .catch(() => {});
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canWaitlist]);

  return (
    <section className="section" id="ecosystem-interop" aria-labelledby="ecosystem-title">
      <div className="section-heading">
        <div>
          <label>M03 / M04 / M22–M25 / M30 / M38 / M39 ECOSYSTEM</label>
          <h2 id="ecosystem-title">Ecosystem, telemedicine, ABDM/FHIR &amp; gated modules</h2>
          <p className="helper-text">M22 (HR), M23 (Portal), M38 (AI), and M39 (IoT) remain server-gated until explicit activation approval.</p>
        </div>
      </div>

      {notice && <p className="registration-success" role="status">{notice}</p>}

      <div className="clinical-note-grid">
        {canWaitlist && (
          <article className="panel">
            <h3>Appointment waitlist ({waitlist.length})</h3>
            <ul>{waitlist.map(w => <li key={w.id}>{w.preferredDate} · {w.priority} — {w.status}</li>)}</ul>
          </article>
        )}
        {canInterop && hospitalId && (
          <article className="panel">
            <h3>Interoperability (FHIR / HL7 / ABDM / DICOM)</h3>
            <form onSubmit={async e => { e.preventDefault(); if (!interopRef.trim()) return; const res = await queueInteropMessage(baseUrl, accessToken, tenantId, hospitalId, { standard: "FHIR_R4", direction: "Outbound", resourceType: "Patient", externalRef: interopRef.trim() }); setInteropRef(""); setNotice(`Queued ${res.standard} message (${res.status}).`); }}>
              <input aria-label="External resource reference" placeholder="FHIR / ABHA reference" value={interopRef} onChange={e => setInteropRef(e.target.value)} />
              <button type="submit" disabled={!interopRef.trim()}>Queue FHIR message</button>
            </form>
          </article>
        )}
      </div>
    </section>
  );
}
