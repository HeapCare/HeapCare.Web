import { useEffect, useMemo, useState } from "react";
import {
  acknowledgePharmacyHandoff,
  ApiError,
  rejectPharmacyHandoff,
  type OpdPrescription,
  type PrescriptionPharmacyHandoff
} from "../../api/heapcare";
import "./PharmacyHandoffWorkspace.css";

interface PharmacyHandoffWorkspaceProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  hospitalName: string;
  permissions: string[];
  prescriptions: OpdPrescription[];
  isActive?: boolean;
  onBusyChange?: (busy: boolean) => void;
  onPrescriptionUpdated?: (prescription: OpdPrescription) => void;
}

interface HandoffRow {
  prescription: OpdPrescription;
  handoff: PrescriptionPharmacyHandoff;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The pharmacy hand-off decision could not be completed. Try again.";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

function pendingSignedHandoff(prescription: OpdPrescription): PrescriptionPharmacyHandoff | null {
  return prescription.status === "Signed"
    ? prescription.pharmacyHandoffs.find(handoff => handoff.eventType === "PrescriptionSigned" && handoff.status === "Pending") ?? null
    : null;
}

export function PharmacyHandoffWorkspace({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  hospitalName,
  permissions,
  prescriptions,
  isActive = true,
  onBusyChange,
  onPrescriptionUpdated
}: PharmacyHandoffWorkspaceProps) {
  const canRead = permissions.includes("pharmacy.prescription.read");
  const canManage = permissions.includes("pharmacy.prescription.manage");
  const [items, setItems] = useState<OpdPrescription[]>(prescriptions);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [actingKey, setActingKey] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setItems(prescriptions);
    setReasons({});
    setActingKey("");
    setActionError("");
    setNotice("");
  }, [hospitalId, prescriptions]);

  const rows = useMemo<HandoffRow[]>(() => items.filter(item => item.hospitalId === hospitalId).flatMap(prescription => {
    const handoff = pendingSignedHandoff(prescription);
    return handoff ? [{ prescription, handoff }] : [];
  }), [hospitalId, items]);

  function replacePrescription(updated: OpdPrescription) {
    setItems(current => current.map(item => item.id === updated.id ? updated : item));
    onPrescriptionUpdated?.(updated);
  }

  async function decide(row: HandoffRow, decision: "acknowledge" | "reject") {
    if (!canManage || !isActive || actingKey) return;
    const reason = reasons[row.handoff.id]?.trim() ?? "";
    if (decision === "reject" && (reason.length < 1 || reason.length > 500)) {
      setActionError("Enter a rejection reason between one and 500 characters.");
      return;
    }

    const key = `${row.prescription.id}:${row.handoff.id}`;
    setActingKey(key);
    setActionError("");
    setNotice("");
    onBusyChange?.(true);
    try {
      const updated = decision === "acknowledge"
        ? await acknowledgePharmacyHandoff(baseUrl, accessToken, tenantId, hospitalId, row.prescription.id, row.handoff.id)
        : await rejectPharmacyHandoff(
          baseUrl,
          accessToken,
          tenantId,
          hospitalId,
          row.prescription.id,
          row.handoff.id,
          { reason }
        );
      replacePrescription(updated);
      setNotice(decision === "acknowledge"
        ? `Prescription ${row.prescription.prescriptionNumber} acknowledged for pharmacy review.`
        : `Prescription ${row.prescription.prescriptionNumber} rejected with an attributed reason.`);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setActingKey("");
      onBusyChange?.(false);
    }
  }

  return (
    <section className="section pharmacy-handoff-section" id="pharmacy-handoffs" aria-labelledby="pharmacy-handoffs-title">
      <div className="section-heading">
        <div>
          <label>PHARMACY</label>
          <h2 id="pharmacy-handoffs-title">Prescription hand-off review</h2>
          <p className="helper-text">
            Review signed prescriptions handed to {hospitalName}. This workspace records acknowledgement or rejection only; it does not dispense medication, update stock, or record MAR administration.
          </p>
        </div>
      </div>

      {!canRead && (
        <p className="inline-status" role="status">
          The pharmacy prescription read permission is required to view this workspace. Ask a tenant administrator to configure the hospital role.
        </p>
      )}

      {canRead && !canManage && (
        <p className="inline-status" role="status">
          You can review the supplied hand-off details, but pharmacy.prescription.manage is required to acknowledge or reject a hand-off.
        </p>
      )}

      {canRead && notice && <p className="registration-success" role="status">{notice}</p>}
      {canRead && actionError && <p className="inline-error" role="alert">{actionError}</p>}

      {canRead && rows.length === 0 && (
        <p className="inline-status" role="status">
          No signed prescription hand-offs are available in the supplied hospital-scoped results.
        </p>
      )}

      {canRead && rows.length > 0 && (
        <div className="pharmacy-handoff-list">
          {rows.map(row => {
            const key = `${row.prescription.id}:${row.handoff.id}`;
            const busy = actingKey === key;
            return (
              <article className="pharmacy-handoff-card" key={key}>
                <div className="pharmacy-handoff-card-heading">
                  <div>
                    <strong>{row.prescription.prescriptionNumber}</strong>
                    <span>Signed {formatDate(row.prescription.signedAtUtc ?? row.handoff.createdAtUtc)}</span>
                  </div>
                  <span className="status-pill status-pending">Pending acknowledgement</span>
                </div>
                <p className="helper-text">{row.prescription.items.length} medication line{row.prescription.items.length === 1 ? "" : "s"} · prescription details are read-only here.</p>
                <ul className="pharmacy-handoff-lines">
                  {row.prescription.items.map(item => (
                    <li key={item.id}>
                      <strong>{item.medicationDisplayName}</strong>
                      <span>{item.strength} · {item.dose} · {item.route} · {item.frequency}</span>
                    </li>
                  ))}
                </ul>
                {canManage && (
                  <div className="pharmacy-handoff-decision">
                    <label htmlFor={`pharmacy-rejection-${row.handoff.id}`}>Rejection reason (required only when rejecting)</label>
                    <textarea
                      id={`pharmacy-rejection-${row.handoff.id}`}
                      value={reasons[row.handoff.id] ?? ""}
                      maxLength={500}
                      rows={2}
                      onChange={event => setReasons(current => ({ ...current, [row.handoff.id]: event.target.value }))}
                      disabled={!!actingKey || !isActive}
                    />
                    <div className="registration-actions">
                      <button type="button" onClick={() => void decide(row, "acknowledge")} disabled={!!actingKey || !isActive}>
                        {busy ? "Saving…" : "Acknowledge hand-off"}
                      </button>
                      <button type="button" className="secondary-action" onClick={() => void decide(row, "reject")} disabled={!!actingKey || !isActive}>
                        Reject hand-off
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
