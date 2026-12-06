import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ensureTaskNavigationLinkVisible } from "./task-navigation";

type BrowserUser = { username: string; password: string };
type BrowserManifest = {
  users?: Record<string, BrowserUser>;
  tenantAId?: string;
  hospitalAId?: string;
  departmentAId?: string;
  ipdUiQueueEntryId?: string;
  ipdUiQueueTokenNumber?: number;
  ipdUiQueueDateLocal?: string;
  ipdUiPatientFamilyName?: string;
};

function loadManifest(): BrowserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must reference the ephemeral CI manifest.");
  return JSON.parse(readFileSync(path, "utf8")) as BrowserManifest;
}

async function signIn(page: Page, user: BrowserUser): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  await page.locator("#username").fill(user.username);
  await page.locator("#password").fill(user.password);
  await page.locator("#kc-login").click();
  await page.waitForURL(url => url.origin === "http://localhost:8080" && url.pathname === "/");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

function apiUrl(path: string): (url: URL) => boolean {
  return url => url.origin === "http://localhost:8081" && url.pathname === path;
}

const requestReason = "Synthetic browser IPD admission recommendation only.";
const cancellationReason = "Synthetic browser admission recommendation withdrawn before review.";
const decisionReason = "Synthetic browser admission coordinator approval only.";
let createdAdmissionRequestId = "";

test.describe.serial("real Keycloak doctor-to-IPD admission desk workflow", () => {
  test("verified doctor submits a request from a signed OPD encounter", async ({ page }) => {
    const manifest = loadManifest();
    const doctor = manifest.users?.["clinical-user"];
    expect(doctor?.username).toBeTruthy();
    expect(doctor?.password).toBeTruthy();
    for (const key of ["tenantAId", "hospitalAId", "departmentAId", "ipdUiQueueEntryId", "ipdUiQueueTokenNumber", "ipdUiQueueDateLocal", "ipdUiPatientFamilyName"] as const) {
      expect(manifest[key], `CI manifest must include ${key}`).toBeTruthy();
    }

    await signIn(page, doctor!);
    await page.locator("#tenant-select").selectOption(manifest.tenantAId!);
    await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);

    await (await ensureTaskNavigationLinkVisible(page, "Clinical worklist")).click();
    await page.locator("#clinical-department").selectOption(manifest.departmentAId!);
    await page.locator("#clinical-queue-date").fill(manifest.ipdUiQueueDateLocal!);

    const refresh = page.getByRole("button", { name: "Refresh clinical queue" });
    await expect(refresh).toBeEnabled();
    const queueResponse = page.waitForResponse(response =>
      apiUrl(`/api/v1/hospitals/${manifest.hospitalAId}/queue`)(new URL(response.url())) &&
      response.request().method() === "GET"
    );
    await refresh.click();
    expect((await queueResponse).status()).toBe(200);

    await expect(page.getByRole("article", {
      name: "Clinical queue token " + manifest.ipdUiQueueTokenNumber
    })).toBeVisible();
    const openEncounter = page.getByRole("button", {
      name: "Open encounter for queue token " + manifest.ipdUiQueueTokenNumber
    });
    const encounterResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname.endsWith(
        "/opd/queue/" + manifest.ipdUiQueueEntryId + "/encounter"
      ) &&
      response.request().method() === "GET"
    );
    await expect(openEncounter).toBeEnabled();
    await openEncounter.click();
    expect((await encounterResponse).status()).toBe(200);

    // Clinical details stay hidden until the user confirms the hospital patient identity.
    // The signed-encounter IPD request panel loads its history only after that confirmation.
    const identityConfirmed = page.getByRole("checkbox", {
      name: "I have verified the patient identity before documenting"
    });
    await expect(identityConfirmed).toBeVisible();
    const historyResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
      response.request().method() === "GET"
    );
    await identityConfirmed.check();
    expect((await historyResponse).status()).toBe(200);

    await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
    await expect(page.locator(".clinical-patient-banner")).toContainText(manifest.ipdUiPatientFamilyName!);

    const panel = page.locator(".admission-request-panel");
    await expect(panel.getByRole("heading", { name: "Request inpatient admission" })).toBeVisible();
    await expect(panel).toContainText("signed OPD encounter");
    await expect(panel).toContainText("does not admit the patient or reserve a bed");

    await expect(panel.getByLabel("Clinical reason for admission request *")).toBeVisible();

    await panel.getByLabel("Clinical reason for admission request *").fill(requestReason);
    await panel.getByLabel("Intended inpatient department (optional)").selectOption(manifest.departmentAId!);

    const submitResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Submit admission request" }).click();
    const response = await submitResponse;
    expect(response.status()).toBe(201);
    const created = await response.json() as { id: string; status: string; admissionId: string | null };
    expect(created.id).toBeTruthy();
    expect(created.status).toBe("Pending");
    expect(created.admissionId).toBeNull();
    createdAdmissionRequestId = created.id;

    await expect(panel).toContainText("Pending");
    await expect(panel).toContainText("no bed has been allocated");
    await expect(panel.getByRole("button", { name: /Approve admission/ })).toHaveCount(0);

    // The requesting clinician may withdraw only its own still-pending request,
    // and cancellation requires a reason. A fresh request can then be submitted
    // from the same signed encounter without overwriting the terminal history.
    const cancelReason = panel.getByLabel("Reason for cancelling pending admission request *");
    await expect(cancelReason).toBeVisible();
    await cancelReason.fill(cancellationReason);
    const cancelResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname ===
        `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests/${createdAdmissionRequestId}/cancel` &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Cancel pending request" }).click();
    const cancelledResponse = await cancelResponse;
    expect(cancelledResponse.status()).toBe(200);
    const cancelled = await cancelledResponse.json() as {
      id: string;
      status: string;
      cancellationReason: string;
      admissionId: string | null;
    };
    expect(cancelled.id).toBe(createdAdmissionRequestId);
    expect(cancelled.status).toBe("Cancelled");
    expect(cancelled.cancellationReason).toBe(cancellationReason);
    expect(cancelled.admissionId).toBeNull();
    await expect(panel).toContainText("Cancelled");
    await expect(panel).toContainText(cancellationReason);

    await panel.getByLabel("Clinical reason for admission request *").fill(requestReason);
    await panel.getByLabel("Intended inpatient department (optional)").selectOption(manifest.departmentAId!);
    const resubmitResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
      response.request().method() === "POST"
    );
    await panel.getByRole("button", { name: "Submit new request" }).click();
    const resubmittedResponse = await resubmitResponse;
    expect(resubmittedResponse.status()).toBe(201);
    const resubmitted = await resubmittedResponse.json() as { id: string; status: string; admissionId: string | null };
    expect(resubmitted.id).toBeTruthy();
    expect(resubmitted.id).not.toBe(cancelled.id);
    expect(resubmitted.status).toBe("Pending");
    expect(resubmitted.admissionId).toBeNull();
    createdAdmissionRequestId = resubmitted.id;
    await expect(panel).toContainText("Pending");
    await expect(panel).toContainText("awaiting an authorized decision; no bed has been allocated");
  });

  test("separate hospital coordinator approves the request in the IPD admission desk", async ({ page }) => {
    expect(createdAdmissionRequestId, "the doctor browser test must create a pending request first").toBeTruthy();
    const manifest = loadManifest();
    const coordinator = manifest.users?.["ipd-coordinator"];
    expect(coordinator?.username).toBeTruthy();
    expect(coordinator?.password).toBeTruthy();
    expect(manifest.tenantAId).toBeTruthy();
    expect(manifest.hospitalAId).toBeTruthy();

    // The admissions workspace mounts as soon as the coordinator has an active hospital context,
    // even while its navigation section is hidden. Observe the request before sign-in/selection.
    const listResponse = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.origin === "http://localhost:8081" &&
        url.pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
        url.searchParams.get("status") === "Pending" &&
        response.request().method() === "GET";
    });
    await signIn(page, coordinator!);
    await page.locator("#tenant-select").selectOption(manifest.tenantAId!);
    await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);
    expect((await listResponse).status()).toBe(200);

    // The hospital coordinator should start from the role-aware My work landing page
    // landing page and follow its IPD task shortcut, not rely on internal module
    // ordering or a direct URL.
    const overviewLink = await ensureTaskNavigationLinkVisible(page, "Today's work");
    await overviewLink.click();
    await expect(page.getByRole("heading", { name: "Start with your work" })).toBeVisible();

    const admissionShortcut = page.getByRole("link", { name: "Open IPD admission requests" });
    await expect(admissionShortcut).toHaveAttribute("href", "#admissions");
    await admissionShortcut.click();

    const desk = page.locator("#admissions");
    const admissionsLink = await ensureTaskNavigationLinkVisible(page, "Admission decisions");
    await expect(admissionsLink).toBeVisible();
    await expect(desk.getByRole("heading", { name: "Admission requests" })).toBeVisible();

    const row = desk.locator(".admission-request-row").filter({ hasText: requestReason });
    await expect(row).toBeVisible();
    await expect(row).toContainText("Patient identity is not disclosed in this request list");
    await expect(row).not.toContainText("IPD UI");

    await row.getByText("Review decision").click();
    await row.getByLabel("Decision reason (required)").fill(decisionReason);

    const approveResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname ===
        `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests/${createdAdmissionRequestId}/approve` &&
      response.request().method() === "POST"
    );
    await row.getByRole("button", { name: "Approve admission" }).click();
    const approval = await approveResponse;
    expect(approval.status()).toBe(200);
    const approved = await approval.json() as {
      id: string;
      status: string;
      approvalReason: string;
      admissionId: string | null;
    };
    expect(approved.id).toBe(createdAdmissionRequestId);
    expect(approved.status).toBe("Approved");
    expect(approved.approvalReason).toBe(decisionReason);
    expect(approved.admissionId).toBeTruthy();

    await expect(desk.getByText(
      "Admission approved and one inpatient episode created. Bed placement is still a separate step."
    )).toBeVisible();
    await expect(row).toContainText("Approved");
    await expect(row).toContainText("No bed is assigned by this approval");
  });

  test("requesting doctor can refresh the approved status after the separate coordinator decision", async ({ page }) => {
    expect(createdAdmissionRequestId, "the coordinator test must approve the doctor's request first").toBeTruthy();
    const manifest = loadManifest();
    const doctor = manifest.users?.["clinical-user"];
    expect(doctor?.username).toBeTruthy();
    expect(doctor?.password).toBeTruthy();

    await signIn(page, doctor!);
    await page.locator("#tenant-select").selectOption(manifest.tenantAId!);
    await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);
    await (await ensureTaskNavigationLinkVisible(page, "Clinical worklist")).click();
    await page.locator("#clinical-department").selectOption(manifest.departmentAId!);
    await page.locator("#clinical-queue-date").fill(manifest.ipdUiQueueDateLocal!);

    const queueRefresh = page.getByRole("button", { name: "Refresh clinical queue" });
    const queueResponse = page.waitForResponse(response =>
      apiUrl(`/api/v1/hospitals/${manifest.hospitalAId}/queue`)(new URL(response.url())) &&
      response.request().method() === "GET"
    );
    await queueRefresh.click();
    expect((await queueResponse).status()).toBe(200);

    const openEncounter = page.getByRole("button", {
      name: "Open encounter for queue token " + manifest.ipdUiQueueTokenNumber
    });
    await expect(openEncounter).toBeEnabled();
    await openEncounter.click();

    const identityConfirmed = page.getByRole("checkbox", {
      name: "I have verified the patient identity before documenting"
    });
    await expect(identityConfirmed).toBeVisible();
    const initialStatusResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
      response.request().method() === "GET"
    );
    await identityConfirmed.check();
    expect((await initialStatusResponse).status()).toBe(200);

    const panel = page.locator(".admission-request-panel");
    await expect(panel).toContainText("Admission approved");
    await expect(panel).toContainText("Bed placement remains a separate operational step.");
    await expect(panel.getByRole("button", { name: "Cancel pending request" })).toHaveCount(0);

    const refreshedStatusResponse = page.waitForResponse(response =>
      new URL(response.url()).origin === "http://localhost:8081" &&
      new URL(response.url()).pathname === `/api/v1/hospitals/${manifest.hospitalAId}/ipd/admission-requests` &&
      response.request().method() === "GET"
    );
    await panel.getByRole("button", { name: "Refresh status" }).click();
    expect((await refreshedStatusResponse).status()).toBe(200);
    await expect(panel).toContainText("Admission approved");
    await expect(panel).toContainText("Bed placement remains a separate operational step.");
  });
});
