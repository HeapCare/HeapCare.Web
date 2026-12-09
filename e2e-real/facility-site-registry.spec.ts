import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ensureTaskNavigationLinkVisible } from "./task-navigation";

type BrowserUserCredentials = { username: string; password: string };
type BrowserUserManifest = {
  users?: Record<string, BrowserUserCredentials>;
  tenantAId?: string;
  hospitalAId?: string;
};

function loadManifest(): BrowserUserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  return JSON.parse(readFileSync(path, "utf8")) as BrowserUserManifest;
}

async function signIn(page: import("@playwright/test").Page, credentials: BrowserUserCredentials) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  await page.locator("#username").fill(credentials.username);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();
  await page.waitForURL(url => url.origin === "http://localhost:8080" && url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

async function openFacilityWorkspace(page: import("@playwright/test").Page, manifest: BrowserUserManifest) {
  if (!manifest.tenantAId || !manifest.hospitalAId) {
    throw new Error("The browser manifest must include tenant A and Hospital A identifiers.");
  }
  await page.locator("#tenant-select").selectOption(manifest.tenantAId);
  await expect(page.locator("#tenant-select")).toHaveValue(manifest.tenantAId);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId);
  const link = await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await link.click();
  await expect(page.getByRole("heading", { name: "Facility hierarchy" })).toBeVisible();
}

test("real Keycloak TenantAdmin can create and update tenant-owned physical sites", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Mutating site registry test runs once on Chromium in the isolated synthetic tenant.");
  const manifest = loadManifest();
  const credentials = manifest.users?.["tenant-a-admin"];
  expect(credentials?.username, "TenantAdmin browser username must be provisioned").toBeTruthy();
  expect(credentials?.password, "TenantAdmin browser password must be provisioned").toBeTruthy();

  await signIn(page, credentials!);
  await openFacilityWorkspace(page, manifest);

  const registry = page.getByRole("region", { name: "Physical sites" });
  await expect(registry).toBeVisible();
  await expect(registry).toContainText("Parent locations and operating-facility links describe where care is delivered.");
  await expect(registry).toContainText("They do not grant patient, staff, clinical or billing access.");

  const suffix = Date.now().toString(36).toUpperCase();
  const siteName = "CI Browser East Campus " + suffix;
  const updatedName = siteName + " Updated";
  await registry.getByRole("button", { name: "Add site" }).click();
  await registry.getByLabel("Site name *").fill(siteName);
  await registry.getByLabel("Site code").fill("WEB-" + suffix);
  await registry.getByLabel("Site type").selectOption("Campus");
  await registry.getByLabel("Parent site").selectOption(manifest.hospitalAId!);
  await registry.getByLabel("Time zone").fill("Asia/Kolkata");
  await registry.getByRole("button", { name: "Create site" }).click();

  await expect(registry.getByRole("status").filter({ hasText: "Physical site created." })).toBeVisible();
  let siteCard = registry.locator(".facility-site-card").filter({ hasText: siteName });
  await expect(siteCard).toBeVisible();
  await expect(siteCard).toContainText("Campus");
  await expect(siteCard).toContainText("City Hospital");

  await siteCard.getByRole("button", { name: "Edit location" }).click();
  await registry.getByLabel("Site name *").fill(updatedName);
  await registry.getByLabel("Site code").fill("WEB2-" + suffix);
  await registry.getByRole("button", { name: "Save site" }).click();

  await expect(registry.getByRole("status").filter({ hasText: "Physical site updated." })).toBeVisible();
  siteCard = registry.locator(".facility-site-card").filter({ hasText: updatedName });
  await expect(siteCard).toBeVisible();
  await expect(siteCard).toContainText("WEB2-" + suffix);
  await expect(registry.getByRole("button", { name: /delete/i })).toHaveCount(0);
});

test("real Keycloak Hospital-only HospitalAdmin does not receive tenant-wide site registry UI", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Scope-denial UI test runs once on Chromium in the isolated synthetic tenant.");
  const manifest = loadManifest();
  const credentials = manifest.users?.["site-hospital-admin"];
  expect(credentials?.username, "Hospital-scoped synthetic identity must be provisioned").toBeTruthy();
  expect(credentials?.password, "Hospital-scoped synthetic identity password must be provisioned").toBeTruthy();

  const siteRegistryRequests: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin === "http://localhost:8081" && url.pathname.startsWith("/api/v1/facility-sites")) {
      siteRegistryRequests.push(request.method() + " " + url.pathname);
    }
  });

  await signIn(page, credentials!);
  await openFacilityWorkspace(page, manifest);
  await expect(page.getByRole("heading", { name: "Facility hierarchy" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Physical sites" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add site" })).toHaveCount(0);
  expect(siteRegistryRequests, "Hospital-only assignment must not issue tenant-wide site registry requests").toEqual([]);
});
