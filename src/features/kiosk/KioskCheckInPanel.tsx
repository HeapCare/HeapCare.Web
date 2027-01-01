import { useState } from "react";
import { buildKioskTokenPreview } from "../../utils/clinicalAssist";

interface KioskCheckInPanelProps {
  hospitalName: string;
  departments: Array<{ id: string; name: string }>;
  existingQueueCount?: number;
}

export function KioskCheckInPanel({
  hospitalName,
  departments,
  existingQueueCount = 0,
}: KioskCheckInPanelProps) {
  const [phone, setPhone] = useState("");
  const [departmentName, setDepartmentName] = useState(
    departments[0]?.name ?? "General Medicine"
  );
  const [issuedCount, setIssuedCount] = useState(existingQueueCount);
  const [error, setError] = useState("");
  const [token, setToken] = useState<{
    tokenLabel: string;
    normalizedPhone: string;
    departmentName: string;
  } | null>(null);

  function handleCheckIn() {
    setError("");
    try {
      const preview = buildKioskTokenPreview({
        phone,
        departmentName,
        existingQueueCount: issuedCount,
      });
      setToken(preview);
      setIssuedCount((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate kiosk token.");
    }
  }

  return (
    <section
      aria-label="Self-Service Check-In Kiosk"
      style={{
        padding: 20,
        borderRadius: 16,
        background: "#ffffff",
        border: "1px solid #d5e1ee",
        display: "grid",
        gap: 14,
        maxWidth: 520,
      }}
    >
      <div>
        <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1.4, color: "#0e827c" }}>
          SELF-SERVICE KIOSK
        </span>
        <h3 style={{ margin: "4px 0 2px", color: "#10243a" }}>
          {hospitalName} — Walk-in Check-In
        </h3>
        <p style={{ margin: 0, fontSize: 12.5, color: "#5a7184" }}>
          Enter your 10-digit mobile number and select a department to receive a walk-in token.
        </p>
      </div>

      {token ? (
        <div
          style={{
            padding: 18,
            borderRadius: 14,
            background: "#e3f5f1",
            border: "1px solid #9bd8cb",
            textAlign: "center",
            display: "grid",
            gap: 6,
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 700, color: "#0e827c" }}>
            YOUR TOKEN NUMBER
          </span>
          <strong style={{ fontSize: 38, color: "#102e3a", letterSpacing: 1 }}>
            {token.tokenLabel}
          </strong>
          <span style={{ fontSize: 13, color: "#1e3a4c" }}>
            {token.departmentName} · +{token.normalizedPhone}
          </span>
          <div style={{ marginTop: 8 }}>
            <button
              type="button"
              onClick={() => {
                setToken(null);
                setPhone("");
              }}
            >
              Check in next patient
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          <input
            type="tel"
            inputMode="numeric"
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 15 }}
          />
          <select
            value={departmentName}
            onChange={(e) => setDepartmentName(e.target.value)}
            style={{ padding: "10px 12px", borderRadius: 10, border: "1px solid #cbd5e1", fontSize: 14 }}
          >
            {(departments.length > 0
              ? departments
              : [{ id: "gen", name: "General Medicine" }]
            ).map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
          {error && (
            <p className="inline-error" role="alert" style={{ margin: 0 }}>
              {error}
            </p>
          )}
          <button type="button" onClick={handleCheckIn}>
            Get Walk-in Token
          </button>
        </div>
      )}
    </section>
  );
}
