import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

type BrowserUserCredentials = {
  username: string;
  password: string;
};

type BrowserManifest = {
  users?: Record<string, BrowserUserCredentials>;
  tenantAId?: string;
  tenantBId?: string;
  hospitalAId?: string;
  hospitalBId?: string;
};

function loadBrowserUserManifest(): BrowserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) {
    throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  }
  return JSON.parse(readFileSync(path, "utf8")) as BrowserManifest;
}

async function signInWithKeycloak(
  page: import("@playwright/test").Page,
  credentials: BrowserUserCredentials
): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  const username = page.locator("#username");
  if (!(await username.isVisible())) {
    const restart = page.getByRole("button", { name: "Restart login" });
    await expect(restart).toBeVisible();
    await restart.click();
  }
  await username.fill(credentials.username);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();
  await page.waitForURL(url => url.origin === "http://localhost:8080" && url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("real Keycloak tenant-wide HospitalAdmin can query audit metadata and FacilityViewer cannot discover it", async ({ page }) => {
  const manifest = loadBrowserUserManifest();
  const credentials = manifest.users?.shared;
  expect(credentials?.username).toBeTruthy();
  expect(credentials?.password).toBeTruthy();
  expect(manifest.tenantAId).toBeTruthy();
  expect(manifest.tenantBId).toBeTruthy();
  expect(manifest.hospitalAId).toBeTruthy();
  expect(manifest.hospitalBId).toBeTruthy();

  const tenantIdHeaders: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin === "http://localhost:8081" && url.pathname === "/api/v1/audit/events") {
      tenantIdHeaders.push(request.headers()["x-tenant-id"] ?? "");
    }
  });

  await signInWithKeycloak(page, credentials!);
  const tenant = page.locator("#tenant-select");
  await expect(tenant.locator("option[value='" + manifest.tenantAId + "']")).toHaveCount(1);
  await tenant.selectOption(manifest.tenantAId!);
  await expect(tenant).toHaveValue(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);

  const administrationToggle = page.getByRole("button", { name: "Administration", exact: true });
  await expect(administrationToggle).toBeVisible();
  await administrationToggle.click();
  const auditLink = page.getByRole("link", { name: "Audit and compliance", exact: true });
  await expect(auditLink).toBeVisible();
  await auditLink.click();

  const workspace = page.locator("#audit-events");
  await expect(workspace.getByRole("heading", { name: "Tenant audit events" })).toBeVisible();
  await workspace.getByRole("button", { name: "Search audit events" }).click();
  await expect.poll(async () => {
    return tenantIdHeaders.some(value => value === manifest.tenantAId);
  }).toBe(true);
  await expect(workspace.getByRole("status").filter({
    hasText: /audit events|audit event/
  }).first()).toBeVisible();

  await tenant.selectOption(manifest.tenantBId!);
  await expect(tenant).toHaveValue(manifest.tenantBId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalBId!);
  await expect(page.getByRole("link", { name: "Audit and compliance", exact: true })).toHaveCount(0);
  await expect(page.locator("#audit-events")).toHaveCount(0);
});
