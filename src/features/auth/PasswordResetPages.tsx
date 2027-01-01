import { type FormEvent, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";

function buildUrl(path: string): string {
  return apiBaseUrl ? `${apiBaseUrl}${path}` : path;
}

const cardStyle: React.CSSProperties = {
  maxWidth: 460,
  margin: "48px auto",
  background: "#ffffff",
  border: "1px solid #d7e3eb",
  borderRadius: 16,
  padding: "32px 28px",
  boxShadow: "0 18px 40px rgba(16, 46, 58, 0.1)"
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 12px",
  borderRadius: 10,
  border: "1px solid #c6d7e2",
  fontSize: "0.95rem",
  marginTop: 6,
  boxSizing: "border-box"
};

const buttonStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 16px",
  borderRadius: 10,
  border: "none",
  background: "linear-gradient(135deg, #0e827c 0%, #0b6b66 100%)",
  color: "#ffffff",
  fontWeight: 700,
  fontSize: "0.95rem",
  cursor: "pointer",
  marginTop: 18
};

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter your email address.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(buildUrl("/api/v1/auth/forgot-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed })
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(payload?.message ?? "Could not send a password reset link right now.");
        return;
      }
      setMessage(
        payload?.message ??
          "If an active account exists for that email address, a password reset link has been sent."
      );
    } catch {
      setError("Could not reach the server. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", padding: "24px 16px", background: "linear-gradient(145deg, #102e3a 0%, #144d5e 52%, #0e827c 100%)" }}>
      <section style={cardStyle}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <span
            style={{
              display: "inline-grid",
              placeItems: "center",
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "linear-gradient(135deg, #102e3a 0%, #0e827c 100%)",
              color: "#fff",
              fontWeight: 800,
              fontSize: 18
            }}
            aria-hidden="true"
          >
            H
          </span>
          <strong style={{ fontSize: "1.15rem", color: "#102e3a" }}>HeapCare</strong>
        </div>

        <h1 style={{ margin: "0 0 8px", fontSize: "1.45rem", color: "#102e3a" }}>Forgot your password?</h1>
        <p style={{ margin: "0 0 20px", color: "#4d6775", fontSize: "0.93rem", lineHeight: 1.5 }}>
          Enter your hospital account email address and we&apos;ll send you a one-time link to set a new password.
        </p>

        {message ? (
          <div style={{ padding: "12px 14px", borderRadius: 10, background: "#ebf8f5", border: "1px solid #9ad9cc", color: "#0f5c4e", fontSize: "0.92rem" }}>
            {message}
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label style={{ display: "block", fontSize: "0.88rem", fontWeight: 600, color: "#102e3a" }}>
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@hospital.org"
                style={inputStyle}
              />
            </label>

            {error && (
              <p role="alert" style={{ color: "#b42318", fontSize: "0.88rem", margin: "12px 0 0" }}>
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} style={{ ...buttonStyle, opacity: busy ? 0.7 : 1 }}>
              {busy ? "Sending reset link..." : "Send reset link"}
            </button>
          </form>
        )}

        <p style={{ margin: "20px 0 0", fontSize: "0.88rem", textAlign: "center" }}>
          <Link to="/" style={{ color: "#0e827c", fontWeight: 600, textDecoration: "none" }}>
            ← Back to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = useMemo(() => (searchParams.get("token") ?? "").trim(), [searchParams]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!token) {
      setError("This reset link is missing a token. Please request a new reset link.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const response = await fetch(buildUrl("/api/v1/auth/reset-password"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword })
      });
      const payload = (await response.json().catch(() => null)) as { message?: string } | null;
      if (!response.ok) {
        setError(payload?.message ?? "Could not reset your password. Please request a new link.");
        return;
      }
      setDone(true);
    } catch {
      setError("Could not reach the server. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", padding: "24px 16px", background: "linear-gradient(145deg, #102e3a 0%, #144d5e 52%, #0e827c 100%)" }}>
      <section style={cardStyle}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <span
            style={{
              display: "inline-grid",
              placeItems: "center",
              width: 36,
              height: 36,
              borderRadius: 10,
              background: "linear-gradient(135deg, #102e3a 0%, #0e827c 100%)",
              color: "#fff",
              fontWeight: 800,
              fontSize: 18
            }}
            aria-hidden="true"
          >
            H
          </span>
          <strong style={{ fontSize: "1.15rem", color: "#102e3a" }}>HeapCare</strong>
        </div>

        <h1 style={{ margin: "0 0 8px", fontSize: "1.45rem", color: "#102e3a" }}>Set a new password</h1>

        {done ? (
          <div style={{ padding: "12px 14px", borderRadius: 10, background: "#ebf8f5", border: "1px solid #9ad9cc", color: "#0f5c4e", fontSize: "0.92rem" }}>
            Your password has been updated. You can now return to sign in with your new password.
          </div>
        ) : !token ? (
          <p role="alert" style={{ color: "#b42318", fontSize: "0.92rem" }}>
            This reset link is invalid or incomplete. Please{" "}
            <Link to="/forgot-password" style={{ color: "#0e827c", fontWeight: 600 }}>request a new reset link</Link>.
          </p>
        ) : (
          <form onSubmit={handleSubmit}>
            <p style={{ margin: "0 0 16px", color: "#4d6775", fontSize: "0.88rem", lineHeight: 1.5 }}>
              Use 12–128 characters with uppercase, lowercase, a number, and a special character.
            </p>
            <label style={{ display: "block", fontSize: "0.88rem", fontWeight: 600, color: "#102e3a" }}>
              New password
              <input
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                style={inputStyle}
              />
            </label>
            <label style={{ display: "block", fontSize: "0.88rem", fontWeight: 600, color: "#102e3a", marginTop: 14 }}>
              Confirm new password
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                style={inputStyle}
              />
            </label>

            {error && (
              <p role="alert" style={{ color: "#b42318", fontSize: "0.88rem", margin: "12px 0 0" }}>
                {error}
              </p>
            )}

            <button type="submit" disabled={busy} style={{ ...buttonStyle, opacity: busy ? 0.7 : 1 }}>
              {busy ? "Updating password..." : "Update password"}
            </button>
          </form>
        )}

        <p style={{ margin: "20px 0 0", fontSize: "0.88rem", textAlign: "center" }}>
          <Link to="/" style={{ color: "#0e827c", fontWeight: 600, textDecoration: "none" }}>
            ← Back to sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
