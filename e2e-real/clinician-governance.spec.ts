import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

type Credentials = { username: string; password: string };
type Manifest = {
  users?: Record<string, Credentials>;
  tenantAId?: string;
  hospitalAId?: string;
  departmentAId?: string;
  clinicianGovernanceStaffId?: string;
  clinicianGovernanceStaffCode?: string;
  clinicianGovernanceTargetIdentityId?: string;
  clinicianGovernanceValidFrom?: string;
  clinicianGovernanceValidUntil?: string;
};

function loadManifest(): Manifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must reference the ephemeral CI manifest.");
  return JSON.parse(readFileSync(path, "utf8")) as Manifest;
}

async function signIn(page: Page, credentials: Credentials): Promise<void> {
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

function apiPath(path: string): (url: URL) => boolean {
  return url => url.origin === "http://localhost:8081" && url.pathname === path;
}

async function openStaffGovernance(page: Page, manifest: Manifest, userKey: string) {
  const credentials = manifest.users?.[userKey];
  expect(credentials?.username, userKey + " username must be provisioned").toBeTruthy();
  expect(credentials?.password, userKey + " password must be provisioned").toBeTruthy();
  for (const field of [
    "tenantAId", "hospitalAId", "departmentAId", "clinicianGovernanceStaffId",
    "clinicianGovernanceStaffCode", "clinicianGovernanceTargetIdentityId",
    "clinicianGovernanceValidFrom", "clinicianGovernanceValidUntil"
  ] as const) {
    expect(manifest[field], "CI manifest must include " + field).toBeTruthy();
  }

  await signIn(page, credentials!);
  await page.locator("#tenant-select").selectOption(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);
  await page.getByRole("link", { name: "Staff", exact: true }).click();

  const search = page.getByRole("searchbox", { name: "Search staff" });
  await search.fill(manifest.clinicianGovernanceStaffCode!);
  await page.getByRole("button", { name: "Search directory" }).click();

  const staffRecord = page.locator("article.staff-record")
    .filter({ hasText: manifest.clinicianGovernanceStaffCode! });
  await expect(staffRecord).toBeVisible();
  await staffRecord.getByRole("button", { name: "Identity, credentials & privileges" }).click();

  const panel = page.getByRole("region", {
    name: "Clinician governance for " + manifest.clinicianGovernanceStaffCode!
  });
  await expect(panel.getByRole("heading", { name: "Identity, credentials & clinical privileges" })).toBeVisible();
  return panel;
}

const identityReason = "ci_identity_link_request";
const identityDecisionReason = "ci_identity_link_verified";
const credentialReference = "ci-evidence-reference-20261201-0001";
const credentialDecisionReason = "ci_credential_verified";
const privilegeReason = "ci_opd_sign_privilege_request";
const privilegeDecisionReason = "ci_opd_sign_privilege_approved";
let identityLinkId = "";
let credentialEvidenceId = "";
let clinicalPrivilegeId = "";

test.describe.serial("real Keycloak clinician governance and doctor onboarding", () => {
  test("HospitalAdmin requests a staff-to-account link using the opaque tenant identity key", async ({ page }) => {
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "shared");
    const account = panel.getByLabel("Existing active tenant account *");
    await expect(account).toBeVisible();
    await account.selectOption(manifest.clinicianGovernanceTargetIdentityId!);
    await expect(account).toHaveValue(manifest.clinicianGovernanceTargetIdentityId!);

    await panel.getByLabel("Link request reason *").fill(identityReason);
    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/identity-links`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Request identity link" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    const created = await response.json() as { id: string; status: string; userIdentityId: string };
    expect(created.id).toBeTruthy();
    expect(created.status).toBe("Pending");
    expect(created.userIdentityId).toBe(manifest.clinicianGovernanceTargetIdentityId);
    identityLinkId = created.id;
    await expect(panel).toContainText("Identity link request submitted for independent review.");
    await expect(panel).toContainText("Pending");
  });

  test("a different HospitalAdmin independently approves the identity link", async ({ page }) => {
    expect(identityLinkId, "the requester test must create an identity link first").toBeTruthy();
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "clinician-reviewer");
    await expect(panel).toContainText(identityReason);
    await panel.getByLabel("Independent decision reason code").fill(identityDecisionReason);

    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/identity-links/${identityLinkId}/approve`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Approve link" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const approved = await response.json() as { id: string; status: string };
    expect(approved.id).toBe(identityLinkId);
    expect(approved.status).toBe("Active");
    await expect(panel.locator(".governance-status-active")).toContainText("Active");
  });

  test("the requester registers metadata-only professional credential evidence", async ({ page }) => {
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "shared");
    await panel.getByLabel("Opaque evidence reference *").fill(credentialReference);
    await panel.getByLabel("Evidence type *").fill("Professional registration");
    await panel.getByLabel("Issuing authority *").fill("Synthetic CI Review Authority");
    await panel.getByLabel("Valid from").fill(manifest.clinicianGovernanceValidFrom!);
    await panel.getByLabel("Valid until").fill(manifest.clinicianGovernanceValidUntil!);

    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/credentials`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Register evidence" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    const created = await response.json() as { id: string; status: string; evidenceReference?: string };
    expect(created.id).toBeTruthy();
    expect(created.status).toBe("Pending");
    credentialEvidenceId = created.id;
    await expect(panel).toContainText("Credential evidence metadata registered.");
    await expect(panel).toContainText("Pending");
  });

  test("a different HospitalAdmin verifies the professional credential evidence", async ({ page }) => {
    expect(credentialEvidenceId, "the requester test must register credential evidence first").toBeTruthy();
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "clinician-reviewer");
    await expect(panel).toContainText("Professional registration");
    await panel.getByLabel("Independent decision reason code").fill(credentialDecisionReason);

    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/credentials/${credentialEvidenceId}/review`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Verify evidence" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const verified = await response.json() as { id: string; status: string };
    expect(verified.id).toBe(credentialEvidenceId);
    expect(verified.status).toBe("Verified");
    await expect(panel.locator(".governance-status-verified")).toContainText("Verified");
  });

  test("the requester requests an effective-dated department-scoped signing privilege", async ({ page }) => {
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "shared");
    await expect(panel.locator(".governance-status-active")).toContainText("Active");
    await expect(panel.locator(".governance-status-verified")).toContainText("Verified");

    await panel.getByLabel("Clinical capability *").selectOption("opd.encounter.sign");
    await panel.getByLabel("Department scope").selectOption(manifest.departmentAId!);
    await panel.getByLabel("Effective from *").fill(manifest.clinicianGovernanceValidFrom!);
    await panel.getByLabel("Effective until").fill(manifest.clinicianGovernanceValidUntil!);
    await panel.getByLabel("Privilege request reason *").fill(privilegeReason);

    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/privileges`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Request privilege" }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(201);
    const created = await response.json() as { id: string; status: string; capabilityCode: string };
    expect(created.id).toBeTruthy();
    expect(created.status).toBe("Pending");
    expect(created.capabilityCode).toBe("opd.encounter.sign");
    clinicalPrivilegeId = created.id;
    await expect(panel).toContainText("Clinical privilege request submitted.");
  });

  test("a different HospitalAdmin activates the privilege after all prerequisites are met", async ({ page }) => {
    expect(clinicalPrivilegeId, "the requester test must create a pending clinical privilege first").toBeTruthy();
    const manifest = loadManifest();
    const panel = await openStaffGovernance(page, manifest, "clinician-reviewer");
    await expect(panel).toContainText("Pending");
    await panel.getByLabel("Independent decision reason code").fill(privilegeDecisionReason);

    const activate = panel.getByRole("button", { name: "Activate privilege" });
    await expect(activate).toBeEnabled();
    const responsePromise = page.waitForResponse(response =>
      apiPath(`/api/v1/staff/${manifest.clinicianGovernanceStaffId}/clinical/privileges/${clinicalPrivilegeId}/review`)(new URL(response.url())) &&
      response.request().method() === "POST"
    );
    await activate.click();
    const response = await responsePromise;
    expect(response.status()).toBe(200);
    const activated = await response.json() as { id: string; status: string };
    expect(activated.id).toBe(clinicalPrivilegeId);
    expect(activated.status).toBe("Active");
    await expect(panel.locator(".governance-status-active")).toHaveCount(2);
  });
});
