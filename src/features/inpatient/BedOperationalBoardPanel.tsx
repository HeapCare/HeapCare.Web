import { useEffect, useState } from "react";
import {
  blockInpatientBed,
  completeInpatientBedCleaning,
  getWardOccupancySummary,
  listOperationalBeds,
  markInpatientBedOutOfService,
  releaseInpatientBedReservation,
  reserveInpatientBed,
  returnInpatientBedToService,
  unblockInpatientBed,
  type BedOperationalStatusItem,
  type WardOccupancySummaryItem
} from "../../api/heapcare";

interface BedOperationalBoardPanelProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  permissions: string[];
}

export function BedOperationalBoardPanel({
  baseUrl, accessToken, tenantId, hospitalId, permissions
}: BedOperationalBoardPanelProps) {
  const canRead = permissions.includes("inpatient.bed.board.read");
  const canReserve = permissions.includes("inpatient.bed.reserve");
  const canClean = permissions.includes("inpatient.bed.housekeeping");
  const canBlock = permissions.includes("inpatient.bed.block.manage");

  const [wards, setWards] = useState<WardOccupancySummaryItem[]>([]);
  const [beds, setBeds] = useState<BedOperationalStatusItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [reasonByBed, setReasonByBed] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [notice, setNotice] = useState<string>("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!canRead || !hospitalId) return;
    let active = true;
    Promise.all([
      getWardOccupancySummary(baseUrl, accessToken, tenantId, hospitalId),
      listOperationalBeds(baseUrl, accessToken, tenantId, hospitalId, statusFilter || undefined)
    ])
      .then(([occ, list]) => {
        if (!active) return;
        setWards(occ.wards ?? []);
        setBeds(list.items ?? []);
        setError("");
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load operational bed board.");
      });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, canRead, statusFilter, reloadKey]);

  if (!canRead) return null;

  async function runAction(bedId: string, fn: (reason: string) => Promise<unknown>, successMsg: string) {
    const reason = (reasonByBed[bedId] ?? "").trim() || "Operational update";
    setBusyId(bedId);
    setError("");
    setNotice("");
    try {
      await fn(reason);
      setReasonByBed(prev => ({ ...prev, [bedId]: "" }));
      setNotice(successMsg);
      setReloadKey(k => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bed lifecycle action failed.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="panel" aria-labelledby="bed-operational-board-title">
      <div className="section-heading">
        <div>
          <label>M06 BED LIFECYCLE</label>
          <h3 id="bed-operational-board-title">Ward occupancy &amp; bed operational board</h3>
          <p className="helper-text">Beds transition independently across Available, Reserved, Occupied, Cleaning, Blocked, and OutOfService.</p>
        </div>
        <div>
          <label htmlFor="bed-op-status-filter">Status filter</label>
          <select id="bed-op-status-filter" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All statuses</option>
            <option value="Available">Available</option>
            <option value="Reserved">Reserved</option>
            <option value="Occupied">Occupied</option>
            <option value="Cleaning">Cleaning</option>
            <option value="Blocked">Blocked</option>
            <option value="OutOfService">Out of service</option>
          </select>
        </div>
      </div>

      {wards.length > 0 && (
        <div className="ward-occupancy-grid" role="region" aria-label="Ward occupancy summary">
          {wards.map(w => (
            <article key={w.wardId} className="panel">
              <strong>{w.wardName}</strong> <small>({w.departmentName})</small>
              <p>Total: {w.totalBeds} · Available: {w.availableCount} · Reserved: {w.reservedCount} · Occupied: {w.occupiedCount} · Cleaning: {w.cleaningCount} · Blocked: {w.blockedCount} · Out: {w.outOfServiceCount}</p>
            </article>
          ))}
        </div>
      )}

      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      {beds.length === 0 ? (
        <p className="inline-status">No beds match the selected operational filter.</p>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>Bed</th>
              <th>Ward / Room</th>
              <th>Status</th>
              <th>Reason / Notes</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {beds.map(b => (
              <tr key={b.bedId}>
                <td><strong>{b.bedNumber}</strong></td>
                <td>{b.wardName} / {b.roomName}</td>
                <td><span className="status-pill">{b.operationalStatus}</span></td>
                <td>
                  <input
                    aria-label={`Reason for bed ${b.bedNumber}`}
                    placeholder="Operational reason"
                    value={reasonByBed[b.bedId] ?? ""}
                    onChange={e => setReasonByBed(prev => ({ ...prev, [b.bedId]: e.target.value }))}
                    disabled={busyId === b.bedId}
                  />
                  {b.statusReason && <small className="helper-text">{b.statusReason}</small>}
                </td>
                <td>
                  <div className="clinical-actions">
                    {canReserve && b.operationalStatus === "Available" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => reserveInpatientBed(baseUrl, accessToken, tenantId, hospitalId, b.bedId, { holdMinutes: 30, reason }), `Reserved bed ${b.bedNumber}.`)}>Reserve</button>
                    )}
                    {canReserve && b.operationalStatus === "Reserved" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => releaseInpatientBedReservation(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Released reservation for ${b.bedNumber}.`)}>Release</button>
                    )}
                    {canClean && b.operationalStatus === "Cleaning" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => completeInpatientBedCleaning(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Completed cleaning for ${b.bedNumber}.`)}>Complete cleaning</button>
                    )}
                    {canBlock && b.operationalStatus !== "Blocked" && b.operationalStatus !== "Occupied" && b.operationalStatus !== "OutOfService" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => blockInpatientBed(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Blocked bed ${b.bedNumber}.`)}>Block</button>
                    )}
                    {canBlock && b.operationalStatus === "Blocked" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => unblockInpatientBed(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Unblocked bed ${b.bedNumber}.`)}>Unblock</button>
                    )}
                    {canBlock && b.operationalStatus !== "OutOfService" && b.operationalStatus !== "Occupied" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => markInpatientBedOutOfService(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Marked ${b.bedNumber} out of service.`)}>Out of service</button>
                    )}
                    {canBlock && b.operationalStatus === "OutOfService" && (
                      <button type="button" disabled={busyId === b.bedId} onClick={() => runAction(b.bedId, reason => returnInpatientBedToService(baseUrl, accessToken, tenantId, hospitalId, b.bedId, reason), `Returned ${b.bedNumber} to service.`)}>Return to service</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
