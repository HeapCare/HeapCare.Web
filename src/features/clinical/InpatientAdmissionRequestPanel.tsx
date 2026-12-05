import { useEffect, useState } from "react";
import {
  ApiError,
  cancelInpatientAdmissionRequest,
  createInpatientAdmissionRequest,
  listInpatientAdmissionRequests,
  type Department,
  type InpatientAdmissionRequest,
  type OpdEncounter
} from "../../api/heapcare";

interface InpatientAdmissionRequestPanelProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  encounter: Pick<OpdEncounter, "id" | "status">;
  departments: Department[];
  isActive?: boolean;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The admission request could not be completed. Try again.";
}

function statusLabel(request: InpatientAdmissionRequest): string {
  return request.status === "Approved" ? "Admission approved" : request.status;
}

export function InpatientAdmissionRequestPanel({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  encounter,
  departments,
  isActive = true
}: InpatientAdmissionRequestPanelProps) {
  const [existingRequest, setExistingRequest] = useState<InpatientAdmissionRequest | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [refreshingExisting, setRefreshingExisting] = useState(false);
  const [lookupError, setLookupError] = useState("");
  const [reason, setReason] = useState("");
  const [requestedDepartmentId, setRequestedDepartmentId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [success, setSuccess] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  useEffect(() => {
    if (!isActive || (encounter.status !== "Signed" && encounter.status !== "Closed")) return;
    let active = true;
    setLoadingExisting(true);
    setLookupError("");
    setSubmitError("");
    setSuccess("");
    setExistingRequest(null);
    listInpatientAdmissionRequests(baseUrl, accessToken, tenantId, hospitalId, undefined, 1, 1, encounter.id)
      .then(page => {
        if (!active) return;
        const found = page.items.find(item => item.encounterId === encounter.id) ?? null;
        setExistingRequest(found);
      })
      .catch(error => {
        if (active) setLookupError(errorMessage(error));
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => { active = false; };
  }, [isActive, baseUrl, accessToken, tenantId, hospitalId, encounter.id, encounter.status]);

  const refreshStatus = async () => {
    if (!isActive || loadingExisting || refreshingExisting) return;
    setRefreshingExisting(true);
    setLookupError("");
    setSuccess("");
    try {
      const page = await listInpatientAdmissionRequests(
        baseUrl, accessToken, tenantId, hospitalId, undefined, 1, 1, encounter.id
      );
      const found = page.items.find(item => item.encounterId === encounter.id) ?? null;
      setExistingRequest(found);
    } catch (error) {
      setLookupError(errorMessage(error));
    } finally {
      setRefreshingExisting(false);
    }
  };

  const requestIsActive = existingRequest?.status === "Pending" || existingRequest?.status === "Approved";
  const submit = async () => {
    if (!reason.trim() || submitting || loadingExisting || lookupError || requestIsActive) return;
    setSubmitting(true);
    setSubmitError("");
    setSuccess("");
    try {
      const created = await createInpatientAdmissionRequest(
        baseUrl,
        accessToken,
        tenantId,
        hospitalId,
        {
          encounterId: encounter.id,
          reason: reason.trim(),
          requestedDepartmentId: requestedDepartmentId || null
        }
      );
      setExistingRequest(created);
      setReason("");
      setRequestedDepartmentId("");
      setSuccess("Admission request submitted. It is awaiting an authorized decision; no bed has been allocated.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setSubmitError("A pending request already exists for this encounter. Refresh the encounter and review its admission-request status.");
      } else {
        setSubmitError(errorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async () => {
    if (
      !existingRequest ||
      existingRequest.status !== "Pending" ||
      !cancelReason.trim() ||
      submitting ||
      cancelling ||
      refreshingExisting ||
      !!lookupError
    ) return;
    setCancelling(true);
    setSubmitError("");
    setSuccess("");
    try {
      const cancelled = await cancelInpatientAdmissionRequest(
        baseUrl,
        accessToken,
        tenantId,
        hospitalId,
        existingRequest.id,
        { reason: cancelReason.trim() }
      );
      setExistingRequest(cancelled);
      setCancelReason("");
      setSuccess("Admission request cancelled. You may submit a new request if the clinical plan changes.");
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setCancelling(false);
    }
  };

  if (!isActive || (encounter.status !== "Signed" && encounter.status !== "Closed")) return null;

  return (
    <section className="search-panel admission-request-panel" data-tenant-id={tenantId} data-hospital-id={hospitalId} data-encounter-id={encounter.id} aria-labelledby="admission-request-heading">
      <div className="section-heading">
        <div>
          <label>INPATIENT DISPOSITION</label>
          <h4 id="admission-request-heading">Request inpatient admission</h4>
          <p className="helper-text">This request is linked to the signed OPD encounter. The API verifies the requesting clinician and hospital/department privilege. Submission does not admit the patient or reserve a bed.</p>
        </div>
      </div>
      {loadingExisting && <p className="inline-status" role="status">Checking this encounter's admission-request history…</p>}
      {lookupError && (
        <div className="inline-error" role="alert">
          <p>The latest admission-request status could not be verified. Do not rely on a possibly out-of-date status or submit another request until it is checked. {lookupError}</p>
          <button type="button" className="secondary-action" onClick={refreshStatus} disabled={refreshingExisting || loadingExisting}>
            {refreshingExisting ? "Checking…" : "Try again"}
          </button>
        </div>
      )}
      {existingRequest && (
        <div className="amendment-item">
          <div className="encounter-heading">
            <strong>{statusLabel(existingRequest)}</strong>
            <span className={"queue-status queue-status-" + existingRequest.status.toLowerCase()}>{existingRequest.status}</span>
          </div>
          <p>{existingRequest.reason}</p>
          <div className="registration-actions">
            <button
              type="button"
              className="secondary-action"
              onClick={refreshStatus}
              disabled={refreshingExisting || loadingExisting || submitting || cancelling}
            >
              {refreshingExisting ? "Refreshing…" : "Refresh status"}
            </button>
          </div>
          {refreshingExisting && <p className="inline-status" role="status">Refreshing the latest admission-request status…</p>}
          {existingRequest.status === "Approved" && existingRequest.admissionId && (
            <p className="inline-status">Inpatient episode created (reference {existingRequest.admissionId.slice(0, 8)}). Bed placement remains a separate operational step.</p>
          )}
          {existingRequest.status === "Rejected" && existingRequest.rejectionReason && (
            <p className="inline-status">Previous decision: {existingRequest.rejectionReason}</p>
          )}
          {existingRequest.status === "Cancelled" && existingRequest.cancellationReason && (
            <p className="inline-status">Previous cancellation: {existingRequest.cancellationReason}</p>
          )}
        </div>
      )}
      {existingRequest?.status === "Pending" && (
        <div className="clinical-note-grid">
          <div>
            <label htmlFor="ipd-request-cancel-reason">Reason for cancelling pending admission request *</label>
            <textarea
              id="ipd-request-cancel-reason"
              rows={2}
              maxLength={500}
              value={cancelReason}
              onChange={event => setCancelReason(event.target.value)}
              disabled={cancelling || submitting}
            />
            <small>{cancelReason.length}/500</small>
          </div>
          <div className="registration-actions">
            <button
              type="button"
              className="secondary-action"
              onClick={cancel}
              disabled={cancelling || submitting || refreshingExisting || !!lookupError || !cancelReason.trim()}
            >
              {cancelling ? "Cancelling…" : "Cancel pending request"}
            </button>
          </div>
        </div>
      )}
      {!requestIsActive && !loadingExisting && !refreshingExisting && !lookupError && (
        <div className="clinical-note-grid">
          <div>
            <label htmlFor="ipd-request-reason">Clinical reason for admission request *</label>
            <textarea id="ipd-request-reason" rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} disabled={submitting} />
            <small>{reason.length}/500</small>
          </div>
          <div>
            <label htmlFor="ipd-request-department">Intended inpatient department (optional)</label>
            <select id="ipd-request-department" value={requestedDepartmentId} onChange={event => setRequestedDepartmentId(event.target.value)} disabled={submitting}>
              <option value="">Not specified</option>
              {departments.map(department => <option key={department.id} value={department.id}>{department.name}{department.code ? " · " + department.code : ""}</option>)}
            </select>
          </div>
        </div>
      )}
      {submitError && <p className="inline-error" role="alert">{submitError}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
      {!requestIsActive && !loadingExisting && !refreshingExisting && !lookupError && (
        <div className="registration-actions">
          <button type="button" onClick={submit} disabled={submitting || !reason.trim()}>
            {submitting ? "Submitting…" : existingRequest ? "Submit new request" : "Submit admission request"}
          </button>
        </div>
      )}
      {requestIsActive && existingRequest?.status === "Pending" && <p className="inline-status" role="status">A request is already pending. Do not submit a duplicate.</p>}
    </section>
  );
}
