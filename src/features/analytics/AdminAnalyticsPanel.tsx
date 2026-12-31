import { useMemo } from "react";

export interface AnalyticsSnapshot {
  totalPatientsToday: number;
  waitingCount: number;
  inProgressCount: number;
  completedCount: number;
  revenueCollected: number;
  revenuePending: number;
  avgWaitMinutes: number;
  lowStockItems: number;
}

export interface AdminAnalyticsPanelProps {
  hospitalName?: string;
  snapshot: AnalyticsSnapshot;
}

export function computeCollectionRate(collected: number, pending: number): number {
  const total = collected + pending;
  if (total <= 0) return 0;
  return Math.round((collected / total) * 100);
}

export function AdminAnalyticsPanel({
  hospitalName,
  snapshot,
}: AdminAnalyticsPanelProps) {
  const collectionRate = useMemo(
    () => computeCollectionRate(snapshot.revenueCollected, snapshot.revenuePending),
    [snapshot.revenueCollected, snapshot.revenuePending]
  );

  const completionRate = useMemo(() => {
    const total = snapshot.waitingCount + snapshot.inProgressCount + snapshot.completedCount;
    if (total <= 0) return 0;
    return Math.round((snapshot.completedCount / total) * 100);
  }, [snapshot.waitingCount, snapshot.inProgressCount, snapshot.completedCount]);

  return (
    <section
      className="analytics-panel"
      aria-label="Admin Operations Analytics"
      style={{
        display: "grid",
        gap: 16,
        padding: 20,
        borderRadius: 16,
        background: "#ffffff",
        border: "1px solid #dce5ed",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <div>
          <label style={{ fontSize: 10, fontWeight: 800, letterSpacing: 1.4, color: "#0e827c" }}>
            OPERATIONS ANALYTICS
          </label>
          <h2 style={{ margin: "4px 0 0", fontSize: 20, color: "#10243a" }}>
            {hospitalName ? `${hospitalName} — Today` : "Today's Hospital Pulse"}
          </h2>
        </div>
        <span
          style={{
            fontSize: 11.5,
            fontWeight: 700,
            padding: "5px 12px",
            borderRadius: 999,
            background: "#e3f5f1",
            color: "#0e827c",
          }}
        >
          Collection Rate: {collectionRate}%
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
          gap: 12,
        }}
      >
        <div style={{ background: "#102e3a", color: "#fff", borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#9ec0cf", letterSpacing: 0.8 }}>OPD FOOTFALL</div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 4 }}>{snapshot.totalPatientsToday}</div>
          <div style={{ fontSize: 11.5, color: "#62d7c2", marginTop: 4 }}>{completionRate}% completed</div>
        </div>

        <div style={{ background: "#f4f8fb", border: "1px solid #dce5ed", borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#5a7184", letterSpacing: 0.8 }}>QUEUE WAIT (AVG)</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#10243a", marginTop: 4 }}>{snapshot.avgWaitMinutes}m</div>
          <div style={{ fontSize: 11.5, color: "#5a7184", marginTop: 4 }}>
            {snapshot.waitingCount} waiting · {snapshot.inProgressCount} active
          </div>
        </div>

        <div style={{ background: "#e6f6ec", border: "1px solid #b7e1c4", borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#14532d", letterSpacing: 0.8 }}>REVENUE COLLECTED</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#14532d", marginTop: 4 }}>
            ₹{snapshot.revenueCollected.toLocaleString("en-IN")}
          </div>
          <div style={{ fontSize: 11.5, color: "#166534", marginTop: 4 }}>
            Pending: ₹{snapshot.revenuePending.toLocaleString("en-IN")}
          </div>
        </div>

        <div
          style={{
            background: snapshot.lowStockItems > 0 ? "#fef7e6" : "#f4f8fb",
            border: `1px solid ${snapshot.lowStockItems > 0 ? "#f5d08a" : "#dce5ed"}`,
            borderRadius: 12,
            padding: 16,
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "#7c510a", letterSpacing: 0.8 }}>PHARMACY ALERTS</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#10243a", marginTop: 4 }}>{snapshot.lowStockItems}</div>
          <div style={{ fontSize: 11.5, color: "#5a7184", marginTop: 4 }}>
            {snapshot.lowStockItems > 0 ? "Low-stock items need reorder" : "Stock levels healthy"}
          </div>
        </div>
      </div>
    </section>
  );
}
