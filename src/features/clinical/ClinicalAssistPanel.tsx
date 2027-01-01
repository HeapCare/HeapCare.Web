import { useRef, useState } from "react";
import { buildDigitalConsentRecord, type ConsentFormType, type DigitalConsentRecord } from "../../utils/gstAndConsent";
import { parseSoapDraftFromTranscript, type SoapDraft } from "../../utils/clinicalAssist";

interface ClinicalAssistPanelProps {
  patientName: string;
  patientMrn?: string;
  editable: boolean;
  onApplySoap: (draft: SoapDraft) => void;
}

export function ClinicalAssistPanel({
  patientName,
  patientMrn,
  editable,
  onApplySoap,
}: ClinicalAssistPanelProps) {
  const [scribeOpen, setScribeOpen] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState<SoapDraft | null>(null);

  const [consentOpen, setConsentOpen] = useState(false);
  const [formType, setFormType] = useState<ConsentFormType>("DpdpPrivacy");
  const [signerName, setSignerName] = useState(patientName);
  const [accepted, setAccepted] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [savedConsents, setSavedConsents] = useState<DigitalConsentRecord[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  return (
    <div style={{ display: "grid", gap: 10, marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="clinical-secondary"
          onClick={() => setScribeOpen((v) => !v)}
        >
          {scribeOpen ? "Hide SOAP Scribe" : "AI Scribe SOAP Draft"}
        </button>
        <button
          type="button"
          className="clinical-secondary"
          onClick={() => setConsentOpen((v) => !v)}
        >
          {consentOpen ? "Hide Consent Form" : "Digital Consent"}
        </button>
      </div>

      {scribeOpen && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid #cdeae3",
            background: "#f3faf8",
            display: "grid",
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 13, color: "#10243a" }}>
            Voice / Transcript → SOAP Draft (Review Required)
          </strong>
          <textarea
            rows={3}
            placeholder="Example: Complaint: Fever for 2 days. Vitals: 100.4F, BP 120/80. Assessment: Viral fever. Plan: Paracetamol 500mg SOS, hydration."
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            style={{ width: "100%", padding: 8, borderRadius: 8, border: "1px solid #cbd5e1" }}
          />
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setDraft(parseSoapDraftFromTranscript(transcript))}
              disabled={!transcript.trim()}
            >
              Parse SOAP Draft
            </button>
            {draft && editable && (
              <button
                type="button"
                className="clinical-secondary"
                onClick={() => onApplySoap(draft)}
              >
                Apply to Consultation Note
              </button>
            )}
          </div>
          {draft && (
            <div style={{ fontSize: 12.5, color: "#334155", display: "grid", gap: 4 }}>
              <div><strong>S:</strong> {draft.subjective || "—"}</div>
              <div><strong>O:</strong> {draft.objective || "—"}</div>
              <div><strong>A:</strong> {draft.assessment || "—"}</div>
              <div><strong>P:</strong> {draft.plan || "—"}</div>
            </div>
          )}
        </div>
      )}

      {consentOpen && (
        <div
          style={{
            padding: 14,
            borderRadius: 12,
            border: "1px solid #d5e1ee",
            background: "#f8fafc",
            display: "grid",
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 13, color: "#10243a" }}>
            Digital Consent Capture (DPDP / Admission / Surgical)
          </strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <select
              value={formType}
              onChange={(e) => setFormType(e.target.value as ConsentFormType)}
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
            >
              <option value="DpdpPrivacy">DPDP Data Privacy</option>
              <option value="Admission">Admission Consent</option>
              <option value="Surgical">Surgical Consent</option>
              <option value="Teleconsultation">Teleconsultation Consent</option>
            </select>
            <input
              type="text"
              placeholder="Patient / Guardian signer name"
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              style={{ flex: "1 1 200px", padding: "7px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
            />
          </div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
            />
            I confirm the patient or authorized guardian has reviewed and signed this consent.
          </label>
          <div style={{ display: "grid", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 11.5, color: "#475569", fontWeight: 600 }}>Signature Pad (optional)</span>
              <button
                type="button"
                className="clinical-secondary"
                style={{ padding: "2px 8px", fontSize: 11 }}
                onClick={() => {
                  const ctx = canvasRef.current?.getContext("2d");
                  if (ctx && canvasRef.current) {
                    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
                  }
                }}
              >
                Clear
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={360}
              height={90}
              style={{
                width: "100%",
                maxWidth: 360,
                height: 90,
                borderRadius: 8,
                border: "1px dashed #94a3b8",
                background: "#ffffff",
                touchAction: "none",
              }}
              onPointerDown={(e) => {
                const canvas = canvasRef.current;
                const ctx = canvas?.getContext("2d");
                if (!canvas || !ctx) return;
                const rect = canvas.getBoundingClientRect();
                drawingRef.current = true;
                ctx.beginPath();
                ctx.lineWidth = 2;
                ctx.strokeStyle = "#10243a";
                ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
              }}
              onPointerMove={(e) => {
                if (!drawingRef.current) return;
                const canvas = canvasRef.current;
                const ctx = canvas?.getContext("2d");
                if (!canvas || !ctx) return;
                const rect = canvas.getBoundingClientRect();
                ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                ctx.stroke();
              }}
              onPointerUp={() => { drawingRef.current = false; }}
              onPointerLeave={() => { drawingRef.current = false; }}
            />
          </div>
          {consentError && (
            <p className="inline-error" role="alert" style={{ margin: 0 }}>
              {consentError}
            </p>
          )}
          <div>
            <button
              type="button"
              onClick={() => {
                setConsentError("");
                try {
                  const record = buildDigitalConsentRecord({
                    formType,
                    patientName: patientName || "Patient",
                    patientMrn,
                    signerName,
                    accepted,
                  });
                  setSavedConsents((prev) => [record, ...prev]);
                  setAccepted(false);
                } catch (err) {
                  setConsentError(err instanceof Error ? err.message : "Could not record consent.");
                }
              }}
            >
              Capture Consent Record
            </button>
          </div>
          {savedConsents.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: "#14532d" }}>
              {savedConsents.map((c, idx) => (
                <li key={`${c.formType}-${idx}`}>
                  <strong>{c.formType}</strong> signed by {c.signerName} at{" "}
                  {new Date(c.capturedAtUtc).toLocaleString("en-IN")} (v{c.version})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
