import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

type Credentials = { username: string; password: string };
type BrowserManifest = {
  users?: Record<string, Credentials>;
  initialTenantAdminInvitation?: {
    username: string;
    password: string;
    email: string;
    secret: string;
    tenantId: string;
  };
};

function loadManifest(): BrowserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI fixture file.");
  return JSON.parse(readFileSync(path, "utf8")) as BrowserManifest;
}

async function completeKeycloakLogin(
  page: import("@playwright/test").Page,
  credentials: Credentials
) {
  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  const usernameField = page.locator("#username");
  // Keycloak can keep the previous SSO account selected for prompt=login.
  // "Restart login" clears that selection and exposes the account chooser.
  if (!(await usernameField.isVisible())) {
    const restartLogin = page.getByRole("button", { name: "Restart login" });
    await expect(restartLogin).toBeVisible();
    await restartLogin.click();
  }
  await expect(usernameField).toBeVisible();
  await usernameField.fill(credentials.username);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();
}

test("real Keycloak invitee switches identity and accepts the initial TenantAdmin invitation", async ({ page }) => {
  const manifest = loadManifest();
  const platform = manifest.users?.platform;
  const invitation = manifest.initialTenantAdminInvitation;
  expect(platform?.username).toBeTruthy();
  expect(platform?.password).toBeTruthy();
  expect(invitation?.username).toBeTruthy();
  expect(invitation?.password).toBeTruthy();
  expect(invitation?.email).toMatch(/^[^@]+@heapcare\.invalid$/);
  expect(invitation?.secret).toMatch(/^[A-Za-z0-9_-]{40,64}$/);
  expect(invitation?.tenantId).toMatch(/^[0-9a-f-]{36}$/i);

  // Begin with the already-authorized PlatformOperator identity, reproducing
  // the common case where an operator hands the one-time secret to an invitee
  // in a browser that is already signed in.
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await completeKeycloakLogin(page, platform!);
  await page.waitForURL(url => url.origin === "http://localhost:8080" && url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  await page.goto("/accept-invitation");
  await expect(page.getByRole("heading", { name: "Accept your HeapCare invitation" })).toBeVisible();
  await expect(page.getByLabel("Signed-in identity email")).toHaveValue(/heapcare-ci-platform-/);

  // The page must clear the previous local OIDC user and explicitly prompt
  // Keycloak for fresh credentials rather than silently reusing PlatformOperator.
  await page.getByRole("button", { name: "Use a different sign-in identity" }).click();
  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth") &&
    url.searchParams.get("prompt") === "login"
  );
  await completeKeycloakLogin(page, invitation!);
  await page.waitForURL(url =>
    url.origin === "http://localhost:8080" &&
    url.pathname === "/accept-invitation"
  );

  await expect(page.getByLabel("Signed-in identity email")).toHaveValue(invitation!.email);
  await expect(page.getByText("The identity provider confirms this email address is verified.")).toBeVisible();
  await page.getByLabel("One-time invitation secret").fill(invitation!.secret);

  const acceptanceResponse = page.waitForResponse(response =>
    response.url() === "http://localhost:8081/api/v1/invitations/accept" &&
    response.request().method() === "POST"
  );
  await page.getByRole("button", { name: "Accept invitation" }).click();
  const response = await acceptanceResponse;
  expect(response.status()).toBe(201);

  const payload = await response.json() as {
    invitationId: string;
    tenantId: string;
    membershipCreated: boolean;
    assignedRoles: string[];
  };
  expect(payload.tenantId).toBe(invitation!.tenantId);
  expect(payload.membershipCreated).toBe(true);
  expect(payload.assignedRoles).toEqual(["TenantAdmin"]);

  await expect(page.getByRole("heading", { name: "Invitation accepted" })).toBeVisible();
  await expect(page.getByText(invitation!.tenantId)).toBeVisible();
  await expect(page.getByText("TenantAdmin", { exact: true })).toBeVisible();
  await expect(page.getByLabel("One-time invitation secret")).toHaveCount(0);
  await expect(page.getByText(/tenant may still require activation by its PlatformOperator/i)).toBeVisible();

  // The one-time secret must be cleared from the component and must never be
  // copied into URL or persistent/session browser storage.
  expect(page.url()).not.toContain(invitation!.secret);
  const browserStorage = await page.evaluate(() => JSON.stringify({
    local: Object.values(window.localStorage),
    session: Object.values(window.sessionStorage)
  }));
  expect(browserStorage).not.toContain(invitation!.secret);
});
