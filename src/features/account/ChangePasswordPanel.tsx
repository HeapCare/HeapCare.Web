import { useState } from "react";
import { changeOwnPassword } from "../../api/heapcare";

interface ChangePasswordPanelProps {
  baseUrl: string;
  accessToken: string;
  onClose: () => void;
}

export function ChangePasswordPanel({ baseUrl, accessToken, onClose }: ChangePasswordPanelProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      setError("All password fields are required.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation password do not match.");
      return;
    }
    if (newPassword.length < 12) {
      setError("New password must be at least 12 characters and include uppercase, lowercase, digit, and special characters.");
      return;
    }

    setBusy(true);
    try {
      await changeOwnPassword(baseUrl, accessToken, { currentPassword, newPassword, confirmPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Password updated successfully. Use your new password on your next sign-in.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" role="region" aria-label="Change password">
      <div className="panel-header">
        <div>
          <h3>Change password</h3>
          <p className="helper-text">Update your sign-in password directly from the HeapCare portal (12–128 chars, uppercase, lowercase, digit, special character).</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy}>Close</button>
      </div>
      <form onSubmit={handleSubmit} className="appointment-grid">
        <div>
          <label htmlFor="self-current-password">Current password</label>
          <input id="self-current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor="self-new-password">New password</label>
          <input id="self-new-password" type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} disabled={busy} />
        </div>
        <div>
          <label htmlFor="self-confirm-password">Confirm new password</label>
          <input id="self-confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} disabled={busy} />
        </div>
        <div className="registration-actions">
          <button type="submit" disabled={busy}>{busy ? "Updating…" : "Update password"}</button>
        </div>
      </form>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {success && <p className="registration-success" role="status">{success}</p>}
    </section>
  );
}
