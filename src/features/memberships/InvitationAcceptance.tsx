import { useEffect, useState } from "react";
import type { User } from "oidc-client-ts";
import { Link, useNavigate } from "react-router-dom";
import {
  ApiError,
  acceptTenantInvitation,
  type TenantInvitationAcceptance
} from "../../api/heapcare";
import { isAuthenticationConfigured, userManager } from "../../auth/oidc";

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The invitation could not be accepted. Check the secret and try again.";
}

export function InvitationAcceptance() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [switchingIdentity, setSwitchingIdentity] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState<TenantInvitationAcceptance | null>(null);

  useEffect(() => {
    let active = true;
    const manager = userManager;
    if (!manager) {
      setSessionLoading(false);
      return () => { active = false; };
    }

    void manager.getUser()
      .then(currentUser => {
        if (active) setUser(currentUser);
      })
      .catch(() => {
        if (active) setError("The sign-in session could not be loaded. Sign in again.");
      })
      .finally(() => {
        if (active) setSessionLoading(false);
      });

    return () => { active = false; };
  }, []);

  const email = typeof user?.profile.email === "string" ? user.profile.email : "";
  const emailVerified = user?.profile.email_verified === true;
  const canAccept = Boolean(
    user?.access_token &&
    email &&
    emailVerified &&
    secret.trim() &&
    !busy &&
    !switchingIdentity
  );

  async function signIn() {
    setError("");
    const manager = userManager;
    if (!manager) {
      setError("Secure sign-in is not configured for this environment.");
      return;
    }

    try {
      await manager.signinRedirect({ state: { returnTo: "/accept-invitation" } });
    } catch {
      setError("Sign-in could not be started. Return to the workspace and try again.");
    }
  }

  async function switchIdentity() {
    setError("");
    setSecret("");
    const manager = userManager;
    if (!manager) {
      setError("Secure sign-in is not configured for this environment.");
      return;
    }

    setSwitchingIdentity(true);
    try {
      // Remove only the local OIDC user, then force the identity provider to
      // prompt again so an invitee can switch away from an already signed-in
      // PlatformOperator or other account.
      await manager.removeUser();
      setUser(null);
      await manager.signinRedirect({
        state: { returnTo: "/accept-invitation" },
        extraQueryParams: { prompt: "login" }
      });
    } catch {
      setSwitchingIdentity(false);
      setError("The sign-in identity could not be changed. Return to the workspace and try again.");
    }
  }

  async function accept() {
    if (!user?.access_token || !email || !emailVerified || !secret.trim()) {
      setError("Sign in with the invited identity and a verified email address before accepting.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const result = await acceptTenantInvitation(apiBaseUrl ?? "", user.access_token, secret.trim());
      setAccepted(result);
      setSecret("");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="callback invitation-acceptance-page">
      <section className="search-panel invitation-acceptance-panel" aria-labelledby="invitation-acceptance-title">
        <label>SECURE ACCOUNT ONBOARDING</label>
        <h1 id="invitation-acceptance-title">Accept your HeapCare invitation</h1>
        <p className="helper-text">
          Sign in using the invited person’s individual identity. Your email address must be verified by the identity provider.
          The invitation secret is submitted directly to HeapCare and is never placed in the page URL or browser storage.
        </p>

        {sessionLoading ? (
          <p role="status">Checking your secure sign-in session…</p>
        ) : accepted ? (
          <div className="registration-success" role="status">
            <h2>Invitation accepted</h2>
            <p>Your membership has been created successfully.</p>
            <p>Tenant ID: <strong>{accepted.tenantId}</strong></p>
            <p>Assigned role{accepted.assignedRoles.length === 1 ? "" : "s"}: <strong>{accepted.assignedRoles.join(", ")}</strong></p>
            <p>The tenant may still require activation by its PlatformOperator. Acceptance does not grant access to any other tenant or hospital.</p>
            <button type="button" onClick={() => navigate("/", { replace: true })}>Continue to HeapCare</button>
          </div>
        ) : !user ? (
          <div className="invitation-acceptance-signin">
            <p>Sign in first with the identity that received this invitation.</p>
            <button type="button" onClick={signIn} disabled={!isAuthenticationConfigured}>Sign in with invited identity</button>
          </div>
        ) : (
          <div className="invitation-acceptance-form">
            <label htmlFor="invitation-verified-email">Signed-in identity email</label>
            <input id="invitation-verified-email" type="email" value={email || "No email claim returned"} readOnly />
            {emailVerified ? (
              <p className="inline-status" role="status">The identity provider confirms this email address is verified.</p>
            ) : (
              <p className="inline-error" role="alert">
                This identity does not have a verified email claim. Sign in with the invited identity after its email has been verified.
              </p>
            )}
            <label htmlFor="tenant-invitation-secret">One-time invitation secret</label>
            <input
              id="tenant-invitation-secret"
              type="password"
              autoComplete="off"
              value={secret}
              onChange={event => setSecret(event.target.value)}
              maxLength={512}
              disabled={busy || !emailVerified}
            />
            <button type="button" onClick={accept} disabled={!canAccept}>
              {busy ? "Accepting invitation…" : "Accept invitation"}
            </button>
            <button type="button" onClick={switchIdentity} disabled={busy || switchingIdentity}>
              {switchingIdentity ? "Switching sign-in identity…" : "Use a different sign-in identity"}
            </button>
          </div>
        )}

        {error && <p className="inline-error" role="alert">{error}</p>}
        {!accepted && <p className="helper-text">
          Already have access? <Link to="/">Return to the workspace</Link>.
        </p>}
      </section>
    </main>
  );
}
