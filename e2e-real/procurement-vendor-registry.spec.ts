import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ensureTaskNavigationLinkVisible } from "./task-navigation";

type BrowserUserCredentials = {
  username: string;
  password: string;
};

type BrowserManifest = {
  users?: Record<string, BrowserUserCredentials>;
  tenantAId?: string;
  hospitalAId?: string;
  vendorCode?: string;
  vendorName?: string;
};

function loadManifest(): BrowserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE is required.");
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
  await page.waitForURL(url =>
    url.origin === "http://localhost:8080" && url.pathname === "/"
  );
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

test("real Keycloak HospitalAdmin-delegated vendor manager can manage only Hospital A vendors", async ({ page }) => {
  const manifest = loadManifest();
  const credentials = manifest.users?.["vendor-manager"];
  expect(credentials?.username).toBeTruthy();
  expect(credentials?.password).toBeTruthy();
  expect(manifest.tenantAId).toBeTruthy();
  expect(manifest.hospitalAId).toBeTruthy();
  expect(manifest.vendorCode).toBeTruthy();

  const apiEvidence: Array<{ method: string; path: string; tenantId: string; hasBearer: boolean }> = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081" || !url.pathname.includes("/procurement/vendors")) return;
    const headers = request.headers();
    apiEvidence.push({
      method: request.method(),
      path: url.pathname,
      tenantId: headers["x-tenant-id"] ?? "",
      hasBearer: (headers.authorization ?? "").startsWith("Bearer ")
    });
  });

  await signInWithKeycloak(page, credentials!);
  const tenant = page.locator("#tenant-select");
  await expect(tenant.locator("option[value='" + manifest.tenantAId + "']")).toHaveCount(1);
  await tenant.selectOption(manifest.tenantAId!);
  await expect(tenant).toHaveValue(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);

  const vendorLink = await ensureTaskNavigationLinkVisible(page, "Procurement vendors");
  await vendorLink.click();
  const workspace = page.locator("#procurement-vendors");
  await expect(workspace.getByRole("heading", { name: "Vendor directory" })).toBeVisible();

  const seededRow = workspace.getByRole("row", { name: new RegExp(manifest.vendorCode!) });
  await expect(seededRow).toBeVisible();
  await expect(seededRow).toContainText(manifest.vendorName ?? "CI Vendor Registry");

  const browserCode = "BROWSER-" + manifest.vendorCode;
  await workspace.getByRole("button", { name: "Add vendor" }).click();
  await page.getByLabel("Vendor code *").fill(browserCode);
  await page.getByLabel("Vendor name *").fill("Browser Acceptance Supplies");
  await page.getByLabel("Category *").fill("Synthetic supplies");
  await workspace.getByRole("button", { name: "Create vendor" }).click();

  const browserRow = workspace.getByRole("row", { name: new RegExp(browserCode) });
  await expect(browserRow).toBeVisible();
  await expect(browserRow).toContainText("Active");
  await browserRow.getByRole("button", { name: "Edit" }).click();
  await expect(workspace.getByText("Update vendor", { exact: true })).toBeVisible();
  await page.getByLabel("Vendor name *").fill("Browser Acceptance Supplies Updated");
  await page.getByLabel("Active vendor").uncheck();
  await workspace.getByRole("button", { name: "Save vendor" }).click();
  await expect(workspace.getByRole("row", { name: new RegExp(browserCode) })).toContainText("Inactive");
  await expect(workspace.getByRole("row", { name: new RegExp(browserCode) })).toContainText("Browser Acceptance Supplies Updated");

  expect(apiEvidence.some(item =>
    item.method === "POST" && item.path.endsWith("/procurement/vendors") &&
    item.tenantId === manifest.tenantAId && item.hasBearer
  )).toBe(true);
  expect(apiEvidence.some(item =>
    item.method === "PUT" && item.path.includes("/procurement/vendors/") &&
    item.tenantId === manifest.tenantAId && item.hasBearer
  )).toBe(true);
});

test("baseline FacilityViewer cannot discover procurement vendor navigation", async ({ page }) => {
  const manifest = loadManifest();
  const credentials = manifest.users?.["facility-viewer"];
  expect(credentials?.username).toBeTruthy();
  await signInWithKeycloak(page, credentials!);
  const tenant = page.locator("#tenant-select");
  await expect(tenant.locator("option[value='" + manifest.tenantAId + "']")).toHaveCount(1);
  await tenant.selectOption(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);
  await expect(page.getByRole("link", { name: "Procurement vendors", exact: true })).toHaveCount(0);
});
