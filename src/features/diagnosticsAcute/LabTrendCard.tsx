import { classifyLabValue, computeTrendSummary, type TrendPoint } from "../../utils/clinicalAssist";

interface LabTrendCardProps {
  metricLabel: string;
  unit: string;
  lowRef: number;
  highRef: number;
  points: TrendPoint[];
}

export function LabTrendCard({
  metricLabel,
  unit,
  lowRef,
  highRef,
  points,
}: LabTrendCardProps) {
  const summary = computeTrendSummary(points);
  if (!summary) return null;

  const latestFlag = classifyLabValue(summary.latest, lowRef, highRef);
  const badgeStyle =
    latestFlag === "Critical"
      ? { bg: "#fdecec", fg: "#8f1d1d" }
      : latestFlag === "High" || latestFlag === "Low"
      ? { bg: "#fef7e6", fg: "#7c510a" }
      : { bg: "#e6f6ec", fg: "#14532d" };

  const width = 260;
  const height = 64;
  const pad = 8;
  const span = Math.max(summary.max - summary.min, 1);
  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? width / 2
        : pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((p.value - summary.min) / span) * (height - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <article
      className="panel"
      aria-label={`${metricLabel} trend chart`}
      style={{ display: "grid", gap: 8 }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div>
          <strong style={{ color: "#10243a" }}>{metricLabel}</strong>
          <div style={{ fontSize: 12, color: "#5a7184" }}>
            Ref: {lowRef}–{highRef} {unit}
          </div>
        </div>
        <span
          style={{
            padding: "3px 10px",
            borderRadius: 999,
            fontSize: 11.5,
            fontWeight: 700,
            background: badgeStyle.bg,
            color: badgeStyle.fg,
          }}
        >
          {summary.latest} {unit} · {latestFlag}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={`${metricLabel} longitudinal trend`}
        style={{ background: "#f8fafc", borderRadius: 8, border: "1px solid #e2e8f0" }}
      >
        <polyline
          fill="none"
          stroke="#0e827c"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={coords.join(" ")}
        />
      </svg>

      <div style={{ fontSize: 11.5, color: "#475569" }}>
        Min: <strong>{summary.min}</strong> · Max: <strong>{summary.max}</strong> · Change:{" "}
        <strong>
          {summary.deltaFromFirst >= 0 ? `+${summary.deltaFromFirst}` : summary.deltaFromFirst} {unit}
        </strong>
      </div>
    </article>
  );
}
