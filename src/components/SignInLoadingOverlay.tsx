import { useEffect, useState } from "react";

interface SignInLoadingOverlayProps {
  visible: boolean;
  onCancel?: () => void;
}

export function SignInLoadingOverlay({ visible, onCancel }: SignInLoadingOverlayProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!visible) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [visible]);

  if (!visible) return null;

  const statusNote =
    elapsedSeconds >= 10
      ? "The authentication service is waking up from standby. Thanks for your patience — you will be redirected automatically."
      : "Preparing your secure HeapCare sign-in session. This may take up to 30–60 seconds if the server is starting up.";

  return (
    <div
      className="signin-overlay"
      role="dialog"
      aria-modal="true"
      aria-live="polite"
      aria-label="Connecting to HeapCare Sign-In"
    >
      <div className="signin-overlay-card">
        <div className="signin-spinner" aria-hidden="true" />
        <h2>Connecting to HeapCare Sign-In…</h2>
        <p>{statusNote}</p>
        <div className="signin-elapsed">
          {elapsedSeconds > 0 ? `${elapsedSeconds}s elapsed` : "Initializing…"}
        </div>
        {onCancel && (
          <button type="button" className="signin-cancel-btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
