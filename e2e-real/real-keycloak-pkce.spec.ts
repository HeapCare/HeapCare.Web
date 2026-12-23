import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ensureTaskNavigationLinkVisible } from "./task-navigation";

type BrowserUserCredentials = {
  username: string;
  password: string;
};

type BrowserUserManifest = {
  users?: Record<string, BrowserUserCredentials>;
  tenantAId?: string;
  tenantBId?: string;
  facilityViewerMembershipId?: string;
  hospitalAId?: string;
  hospitalBId?: string;
  departmentAId?: string;
  clinicalStaffProfileId?: string;
  clinicalAppointmentPatientId?: string;
  clinicalAppointmentPatientFamilyName?: string;
  queueEntryId?: string;
  queueTokenNumber?: number;
  queueDateLocal?: string;
  patientFamilyName?: string;
  billingInvoiceNumber?: string;
  billingReceiptNumber?: string;
  billingPatientName?: string;
  billingPatientMrn?: string;
  appointmentDateLocal?: string;
  appointmentSessionId?: string;
  appointmentSlotStartsAtUtc?: string;
  appointmentPatientId?: string;
  appointmentPatientFamilyName?: string;
  appointmentManagementCancelDateLocal?: string;
  appointmentManagementCancelPatientId?: string;
  appointmentManagementCancelAppointmentId?: string;
  appointmentManagementCancelPatientFamilyName?: string;
  clinicalQueueEntryId?: string;
  clinicalQueueTokenNumber?: number;
  clinicalQueueDateLocal?: string;
  clinicalPatientFamilyName?: string;
  clinicalPatientId?: string;
  clinicalHistoryEncounterId?: string;
  prescriptionQueueEntryId?: string;
  prescriptionQueueTokenNumber?: number;
  prescriptionQueueDateLocal?: string;
  prescriptionPatientFamilyName?: string;
  prescriptionCatalogueCode?: string;
};

function loadBrowserUserManifest(): BrowserUserManifest {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) {
    throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  }
  return JSON.parse(readFileSync(path, "utf8")) as BrowserUserManifest;
}

function loadBrowserUserForRole(roleKey: string): BrowserUserCredentials {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) {
    throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  }

  const manifest = JSON.parse(readFileSync(path, "utf8")) as BrowserUserManifest;
  const credentials = manifest.users?.[roleKey];
  if (!credentials?.username || !credentials.password) {
    throw new Error("The ephemeral browser test file is missing the requested synthetic role identity.");
  }
  return credentials;
}

async function signInWithKeycloak(page: import("@playwright/test").Page, credentials: BrowserUserCredentials) {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();

  await page.waitForURL(url =>
    url.origin === "http://keycloak.localhost:8082" &&
    url.pathname.endsWith("/protocol/openid-connect/auth")
  );
  await expect(page.locator("#kc-form-login")).toBeVisible();
  const usernameField = page.locator("#username");
  // Re-authentication may keep an existing Keycloak SSO account selected.
  // Restart login before supplying credentials for a different synthetic user.
  if (!(await usernameField.isVisible())) {
    const restartLogin = page.getByRole("button", { name: "Restart login" });
    await expect(restartLogin).toBeVisible();
    await restartLogin.click();
  }
  await expect(usernameField).toBeVisible();
  await usernameField.fill(credentials.username);
  await page.locator("#password").fill(credentials.password);
  await page.locator("#kc-login").click();

  await page.waitForURL(url =>
    url.origin === "http://localhost:8080" &&
    url.pathname === "/"
  );
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
}

function loadBrowserUser(): BrowserUserCredentials {
  const path = process.env.HEAPCARE_BROWSER_TEST_USER_FILE;
  if (!path) {
    throw new Error("HEAPCARE_BROWSER_TEST_USER_FILE must point to the ephemeral CI user credentials file.");
  }

  const credentials = JSON.parse(readFileSync(path, "utf8")) as Partial<BrowserUserCredentials>;
  if (!credentials.username || !credentials.password) {
    throw new Error("The ephemeral browser test user file is incomplete.");
  }

  return {
    username: credentials.username,
    password: credentials.password
  };
}

test("real Keycloak Authorization Code + PKCE sign-in loads persisted tenant workspaces", async ({ page }) => {
  const credentials = loadBrowserUser();
  const hospitalRequests: Array<{ tenantId: string; hasBearerToken: boolean }> = [];
  const patientRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean }> = [];

  // Capture only non-sensitive request evidence. Never retain or print the
  // bearer token, authorization code, username, password or OIDC callback URL.
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081") {
      return;
    }

    const headers = request.headers();
    const evidence = {
      tenantId: headers["x-tenant-id"] ?? "",
        hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
    };

    if (url.pathname === "/api/v1/hospitals") {
      hospitalRequests.push(evidence);
    }

    if (url.pathname.includes("/patients")) {
      patientRequests.push({
        method: request.method(),
        path: url.pathname,
        ...evidence
      });
    }
  });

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

  await page.waitForURL(url =>
    url.origin === "http://localhost:8080" &&
    url.pathname === "/"
  );
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();

  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option")).toHaveCount(3);
  await expect(tenantSelect.locator("option").filter({ hasText: "CI Tenant A" })).toHaveCount(1);
  await expect(tenantSelect.locator("option").filter({ hasText: "CI Tenant B" })).toHaveCount(1);

  const tenantAId = await tenantSelect.locator("option").filter({ hasText: "CI Tenant A" }).getAttribute("value");
  const tenantBId = await tenantSelect.locator("option").filter({ hasText: "CI Tenant B" }).getAttribute("value");
  expect(tenantAId).toBeTruthy();
  expect(tenantBId).toBeTruthy();

  // HospitalAdmin in tenant A can register patients and work with facilities.
  await tenantSelect.selectOption(tenantAId!);
  await expect(page.locator("#hospital-select option:checked")).toHaveText(/CI Hospital A/);
  await ensureTaskNavigationLinkVisible(page, "Register a patient");
  await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await expect(page.getByRole("link", { name: "Register a patient" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Facility and beds" })).toBeVisible();

  await expect.poll(
    () => hospitalRequests.some(item => item.tenantId === tenantAId && item.hasBearerToken)
  ).toBe(true);

  // Exercise reception registration against PostgreSQL. The tenant and hospital
  // were freshly provisioned for this CI run; these are synthetic test values.
  await (await ensureTaskNavigationLinkVisible(page, "Register a patient")).click();
  const uniqueGivenName = "CI" + Date.now().toString();
  await page.locator("#registration-given-name").fill(uniqueGivenName);
  await page.locator("#registration-middle-name").fill("Browser");
  await page.locator("#registration-family-name").fill("Acceptance");
  await page.locator("#registration-dob").fill("1990-02-03");
  await page.getByRole("button", { name: "Check for possible duplicates" }).click();
  await expect(page.getByText("Duplicate review completed")).toBeVisible();
  await page.getByRole("checkbox", { name: /I reviewed the result and followed the hospital identity-check procedure/ }).check();
  await page.getByRole("button", { name: "Register patient" }).click();
  await expect(page.locator(".registration-success")).toContainText(
    new RegExp("Patient " + uniqueGivenName + " Browser Acceptance was registered successfully")
  );

  await (await ensureTaskNavigationLinkVisible(page, "Patient desk")).click();
  await page.getByLabel("Patient name").fill(uniqueGivenName);
  await page.getByRole("button", { name: "Search patients" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await expect(page.locator(".patient-result-selectable")).toContainText(
    uniqueGivenName + " Browser Acceptance"
  );

  expect(patientRequests.some(item => item.method === "POST" &&
    item.path.endsWith("/patients/duplicate-candidates") &&
    item.tenantId === tenantAId && item.hasBearerToken)).toBe(true);
  expect(patientRequests.some(item => item.method === "POST" &&
    /\/patients$/.test(item.path) &&
    item.tenantId === tenantAId && item.hasBearerToken)).toBe(true);
  expect(patientRequests.some(item => item.method === "GET" &&
    item.path.endsWith("/patients") &&
    item.tenantId === tenantAId && item.hasBearerToken)).toBe(true);

  // The same Keycloak subject has only FacilityViewer in tenant B. The selected
  // tenant changes the hospital dataset and removes patient-registration access.
  await tenantSelect.selectOption(tenantBId!);
  await expect(page.locator("#hospital-select option:checked")).toHaveText(/CI Hospital B/);
  await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await expect(page.getByRole("link", { name: "Facility and beds" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Register a patient" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Patient desk" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Find a registered patient" })).toHaveCount(0);

  // FacilityViewer is allowed to read the selected facility hierarchy, but
  // must not receive any mutation or delete controls in the real OIDC UI.
  const facilitiesLink = await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await facilitiesLink.focus();
  await expect(facilitiesLink).toBeFocused();
  await page.keyboard.press("Enter");
  const facilitiesSection = page.locator("#facilities");
  await expect(facilitiesSection.getByRole("heading", { name: "Facility hierarchy" })).toBeVisible();
  for (const action of [
    "Create hospital",
    "Edit hospital",
    "Delete hospital",
    "Create department",
    "Create ward",
    "Create room",
    "Create bed"
  ]) {
    await expect(facilitiesSection.getByRole("button", { name: action, exact: true })).toHaveCount(0);
  }
  await expect(facilitiesSection.locator(".facility-selected-item").getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
  await expect(facilitiesSection.locator(".facility-selected-item").getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);


  await expect.poll(
    () => hospitalRequests.some(item => item.tenantId === tenantBId && item.hasBearerToken)
  ).toBe(true);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});


const persistedRoleBrowserCases = [
  {
    name: "FacilityManager",
    key: "facility-manager",
    visible: ["Facility and beds"],
    hidden: ["Register a patient", "Patient desk", "Appointments", "Arrival queue", "Billing and payments", "Clinical worklist"]
  },
  {
    name: "PatientRegistrar",
    key: "patient-registrar",
    visible: ["Register a patient", "Patient desk", "Appointments", "Arrival queue", "Billing and payments"],
    hidden: ["Clinical worklist"]
  },
  {
    name: "ClinicalUser",
    key: "clinical-user",
    visible: ["Clinical worklist", "Facility and beds"],
    // appointment.read is granted only at Department A in the synthetic CI role
    // assignment, so the navigation link remains hidden until that department
    // becomes the selected organization context.
    hidden: ["Register a patient", "Patient desk", "Appointments", "Arrival queue", "Billing and payments"]
  }
] as const;

for (const roleCase of persistedRoleBrowserCases) {
  test("real Keycloak Authorization Code + PKCE exposes the persisted " + roleCase.name + " workspace", async ({ page }) => {
    const credentials = loadBrowserUserForRole(roleCase.key);
    const hospitalRequests: Array<{ path: string; tenantId: string; hasBearerToken: boolean }> = [];
    const patientRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean }> = [];
    const queueRequests: Array<{ path: string; tenantId: string; hasBearerToken: boolean }> = [];
    const queueRequestDetails: Array<{ path: string; departmentId: string | null; date: string | null; tenantId: string; hasBearerToken: boolean }> = [];
    const queueResponseDetails: Array<{ path: string; departmentId: string | null; date: string | null; status: number }> = [];
    const appointmentRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean; providerStaffId: string | null }> = [];
    const queueResponses: number[] = [];

    // Record only request metadata. Never retain tokens, credentials, or patient data.
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.origin !== "http://localhost:8081") return;
      const headers = request.headers();
      const evidence = {
        path: url.pathname,
        tenantId: headers["x-tenant-id"] ?? "",
        hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
      };
      if (url.pathname === "/api/v1/hospitals") hospitalRequests.push(evidence);
      if (url.pathname.includes("/queue")) {
        queueRequests.push(evidence);
        queueRequestDetails.push({
          ...evidence,
          departmentId: url.searchParams.get("departmentId"),
          date: url.searchParams.get("date")
        });
      }
      if (url.pathname.includes("/patients")) {
        patientRequests.push({
          method: request.method(),
          path: url.pathname,
          ...evidence
        });
      }
      if (url.pathname.includes("/availability-sessions") || url.pathname.includes("/appointments")) {
        appointmentRequests.push({
          method: request.method(),
          path: url.pathname,
          ...evidence,
          providerStaffId: url.searchParams.get("providerStaffId")
        });
      }
    });

    page.on("response", response => {
      const url = new URL(response.url());
      if (url.origin === "http://localhost:8081" && url.pathname.includes("/queue")) {
        queueResponses.push(response.status());
        queueResponseDetails.push({
          path: url.pathname,
          departmentId: url.searchParams.get("departmentId"),
          date: url.searchParams.get("date"),
          status: response.status()
        });
      }
    });

    await signInWithKeycloak(page, credentials);

    const tenantSelect = page.locator("#tenant-select");
    await expect(tenantSelect.locator("option").filter({ hasText: "CI Tenant A" })).toHaveCount(1);
    const tenantAId = await tenantSelect.locator("option").filter({ hasText: "CI Tenant A" }).getAttribute("value");
    expect(tenantAId).toBeTruthy();
    await expect(page.locator("#hospital-select option:checked")).toHaveText(/CI Hospital A/);

    for (const label of roleCase.visible) {
      await ensureTaskNavigationLinkVisible(page, label);
      await expect(page.getByRole("link", { name: label }), roleCase.name + " should see " + label).toBeVisible();
    }
    for (const label of roleCase.hidden) {
      await expect(page.getByRole("link", { name: label }), roleCase.name + " must not see " + label).toHaveCount(0);
    }

    if (roleCase.name === "FacilityManager") {
      const facilitiesLink = await ensureTaskNavigationLinkVisible(page, "Facility and beds");
      await facilitiesLink.focus();
      await expect(facilitiesLink).toBeFocused();
      await page.keyboard.press("Enter");
      const facilitiesSection = page.locator("#facilities");
      await expect(facilitiesSection.getByRole("heading", { name: "Facility hierarchy" })).toBeVisible();
      await expect(facilitiesSection.getByRole("button", { name: "Edit hospital" })).toBeVisible();
      await expect(facilitiesSection.getByRole("button", { name: "Create department" })).toBeVisible();
      await expect(facilitiesSection.getByRole("button", { name: "Delete hospital" })).toHaveCount(0);
      await expect(facilitiesSection.getByRole("button", { name: "Delete department" })).toHaveCount(0);
    }


    await expect.poll(
      () => hospitalRequests.some(item => item.tenantId === tenantAId && item.hasBearerToken)
    ).toBe(true);

    if (roleCase.name === "ClinicalUser") {
      // Local acceptance seeds an isolated in-progress OPD walk-in. This browser
      // journey verifies the live department queue, encounter and patient identity APIs.
      const manifest = loadBrowserUserManifest();
      expect(manifest.hospitalAId).toBeTruthy();
      expect(manifest.appointmentPatientId).toBeTruthy();
      expect(manifest.departmentAId).toBeTruthy();
      expect(manifest.queueEntryId).toBeTruthy();
      expect(manifest.queueTokenNumber).toBeTruthy();
      expect(manifest.queueDateLocal).toBeTruthy();
      expect(manifest.patientFamilyName).toBeTruthy();
      expect(manifest.clinicalQueueEntryId).toBeTruthy();
      expect(manifest.clinicalQueueTokenNumber).toBeTruthy();
      expect(manifest.clinicalQueueDateLocal).toBeTruthy();
      expect(manifest.clinicalPatientFamilyName).toBeTruthy();
      expect(manifest.clinicalPatientId).toBeTruthy();
      expect(manifest.clinicalHistoryEncounterId).toBeTruthy();
      expect(manifest.clinicalStaffProfileId).toBeTruthy();

      // The provider appointment preview is a separate read-only worklist.
      // The Local harness grants appointment.read only through a synthetic
      // Department A role assignment; the built-in ClinicalUser grants remain
      // unchanged. Verify the API-resolved identity and exact provider filter.
      // Register response waits before mounting Overview so a restored
      // department selection cannot race the real API response listeners.
      const staffContextResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname === "/api/v1/me/staff-context" &&
          response.request().method() === "GET";
      });
      const providerAppointmentsResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/appointments" &&
          response.request().method() === "GET" &&
          url.searchParams.get("providerStaffId") === manifest.clinicalStaffProfileId;
      });
      const overviewLink = await ensureTaskNavigationLinkVisible(page, "Today's work");
      await overviewLink.click();
      await expect(page.getByRole("heading", { name: "Hospital activity at a glance" })).toBeVisible();
      // Force a real department transition even if the shell restored a prior selection.
      await page.locator("#overview-department").selectOption("");
      await page.locator("#overview-department").selectOption(manifest.departmentAId!);
      // The synthetic appointment may be on the next hospital-local day when
      // the workflow crosses midnight. Select its actual business date so the
      // preview tests the assigned appointment rather than the default "today".
      await page.locator("#overview-date").fill(manifest.appointmentDateLocal!);

      const staffContextResponse = await staffContextResponsePromise;
      expect(staffContextResponse.status()).toBe(200);
      const staffContext = await staffContextResponse.json() as {
        staffProfileId: string;
        assignments: Array<{ hospitalId: string; departmentId: string | null }>;
      };
      expect(staffContext.staffProfileId).toBe(manifest.clinicalStaffProfileId);
      expect(staffContext.assignments).toHaveLength(1);
      expect(staffContext.assignments[0]).toMatchObject({
        hospitalId: manifest.hospitalAId,
        departmentId: manifest.departmentAId
      });

      // Once Department A is selected, the department-scoped appointment.read
      // assignment becomes effective and its Appointments navigation link may
      // appear. It must not be exposed before the scope is selected.
      await ensureTaskNavigationLinkVisible(page, "Appointments");

      const personalAppointmentResponse = await providerAppointmentsResponsePromise;
      expect(personalAppointmentResponse.status()).toBe(200);
      const personalWorklist = page.getByRole("region", { name: "My appointments" });
      await expect(personalWorklist).toBeVisible();
      await expect(personalWorklist).toContainText("Booked");
      await expect(personalWorklist).not.toContainText(manifest.clinicalAppointmentPatientId!);
      await expect(personalWorklist).not.toContainText(manifest.clinicalAppointmentPatientFamilyName!);
      expect(appointmentRequests.some(item =>
        item.path.endsWith("/appointments") &&
        item.method === "GET" &&
        item.providerStaffId === manifest.clinicalStaffProfileId &&
        item.tenantId === tenantAId &&
        item.hasBearerToken
      )).toBe(true);
      await expect(personalWorklist).not.toContainText(manifest.clinicalPatientId!);
      await expect(personalWorklist).not.toContainText(manifest.clinicalPatientFamilyName!);

       if (roleCase.key === "clinical-user") {
         // Exercise the department-level hand-off with the persisted ClinicalUser
         // token. The card must remain status-only and must not expose patient identity.
         const overviewDate = page.locator("#overview-date");
         if (await overviewDate.inputValue() !== manifest.queueDateLocal!) {
           await overviewDate.fill(manifest.queueDateLocal!);
         }
         await expect.poll(() => queueRequestDetails.some(item =>
           item.path.endsWith("/queue") &&
           item.departmentId === manifest.departmentAId &&
           item.date === manifest.queueDateLocal &&
           item.tenantId === tenantAId &&
           item.hasBearerToken
         )).toBe(true);
         await expect.poll(() => queueResponseDetails.some(item =>
           item.path.endsWith("/queue") &&
           item.departmentId === manifest.departmentAId &&
           item.date === manifest.queueDateLocal &&
           item.status === 200
         )).toBe(true);

         const clinicalHandOff = page.getByRole("region", { name: "Clinical work in progress" });
         await expect(clinicalHandOff).toBeVisible();
         await expect(clinicalHandOff).toContainText(`Token ${manifest.queueTokenNumber}`);
         await expect(clinicalHandOff).toContainText("In Progress");
         await expect(clinicalHandOff).toContainText("Confirm patient identity before reviewing chart details.");
         await expect(clinicalHandOff).not.toContainText(manifest.queueEntryId!);
         await expect(clinicalHandOff).not.toContainText(manifest.patientFamilyName!);
         const clinicalWorklistLink = clinicalHandOff.getByRole("link", {
           name: `Open clinical worklist for token ${manifest.queueTokenNumber}`
         });
         await expect(clinicalWorklistLink).toHaveAttribute("href", "#clinical");
         await clinicalWorklistLink.click();
         await expect(page).toHaveURL(/#clinical$/);

         // Resolve the selected token in the current authorized queue without
         // auto-opening its encounter or exposing patient identity.
         await expect(page.getByRole("status").filter({
           hasText: `Token ${manifest.queueTokenNumber} from My work is highlighted below`
         })).toBeVisible();
         const handoffRow = page.getByRole("article", {
           name: `Clinical queue token ${manifest.queueTokenNumber}`
         });
         await expect(handoffRow).toHaveAttribute("aria-current", "true");
         await expect(handoffRow).toContainText("Selected from My work");
         await expect(handoffRow).not.toContainText(manifest.clinicalPatientId!);
         await expect(handoffRow).not.toContainText(manifest.clinicalPatientFamilyName!);
         await expect(handoffRow.getByRole("button", {
           name: `Open encounter for queue token ${manifest.queueTokenNumber}`
         })).toBeEnabled();
       }

// Leave Clinical after the My work hand-off, then re-enter it so the
      // next request is caused by ClinicalWorkspace's entry effect.
      await (await ensureTaskNavigationLinkVisible(page, "Today's work")).click();
      await expect(page.getByRole("heading", { name: "Hospital activity at a glance" })).toBeVisible();

      // Ignore Overview requests; the next evidence belongs to a fresh
      // ClinicalWorkspace entry, not the already-completed hand-off load.
      queueRequests.length = 0;
      queueResponses.length = 0;
      const clinicalAssignedAppointmentsResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/appointments" &&
          response.request().method() === "GET" &&
          url.searchParams.get("providerStaffId") === manifest.clinicalStaffProfileId &&
          url.searchParams.get("status") === "Booked" &&
          url.searchParams.get("fromDate") === manifest.appointmentDateLocal;
      });
      await (await ensureTaskNavigationLinkVisible(page, "Clinical worklist")).click();

      // The shell's shared Department A context is already selected in Overview.
      // Do not re-select the same department: that would emit an unnecessary
      // context change and remount the workspace.
      const clinicalDepartment = page.locator("#clinical-department");
      await expect(clinicalDepartment).toHaveValue(manifest.departmentAId!);

      // ClinicalWorkspace auto-loads its current hospital-local date on entry.
      // Its date onChange intentionally clears the queue; filling the same date
      // would clear the just-loaded results without changing the effect dependency.
      const clinicalQueueDate = page.locator("#clinical-queue-date");
      if (await clinicalQueueDate.inputValue() !== manifest.queueDateLocal!) {
        await clinicalQueueDate.fill(manifest.queueDateLocal!);
      }

      // The active Clinical workspace must load its authorized worklist without
      // the clinician pressing Refresh. The request evidence contains only the
      // tenant header and whether a bearer token was present, never the token.
      await expect.poll(
        () => queueRequests.some(item => item.tenantId === tenantAId && item.hasBearerToken)
      ).toBe(true);
      await expect.poll(() => queueResponses.includes(200)).toBe(true);
      await expect(page.getByRole("article", {
        name: "Clinical queue token " + manifest.queueTokenNumber
      })).toBeVisible();

      // The appointment date can roll into the next hospital-local day near
      // midnight. Reuse the shared date control so both Queue and the assigned
      // appointment worklist request the same business date.
      if (await clinicalQueueDate.inputValue() !== manifest.appointmentDateLocal!) {
        await clinicalQueueDate.fill(manifest.appointmentDateLocal!);
      }

      // The Clinical landing page must load the provider's booked appointments
      // using the same hospital/department/date context as its queue. The server
      // filter is the verified staff profile; the UI must not reveal patient data.
      const clinicalAssignedAppointmentsResponse = await clinicalAssignedAppointmentsResponsePromise;
      expect(clinicalAssignedAppointmentsResponse.status()).toBe(200);
      const clinicalAppointmentsUrl = new URL(clinicalAssignedAppointmentsResponse.url());
      expect(clinicalAppointmentsUrl.searchParams.get("departmentId")).toBe(manifest.departmentAId);
      expect(clinicalAppointmentsUrl.searchParams.get("fromDate")).toBe(manifest.appointmentDateLocal);
      expect(clinicalAppointmentsUrl.searchParams.get("toDate")).toBe(manifest.appointmentDateLocal);
      const clinicalAppointmentsPage = await clinicalAssignedAppointmentsResponse.json() as {
        items: Array<{ patientId: string; providerStaffId: string; status: string }>;
        totalCount: number;
      };
      expect(clinicalAppointmentsPage.totalCount).toBeGreaterThan(0);
      expect(clinicalAppointmentsPage.items.some(item =>
        item.patientId === manifest.clinicalAppointmentPatientId &&
        item.providerStaffId === manifest.clinicalStaffProfileId &&
        item.status === "Booked"
      )).toBe(true);

      const clinicalAppointmentWorklist = page.getByRole("region", { name: "My booked appointments" });
      await expect(clinicalAppointmentWorklist).toBeVisible();
      await expect(clinicalAppointmentWorklist).toContainText("Booked");
      await expect(clinicalAppointmentWorklist).not.toContainText(manifest.clinicalAppointmentPatientId!);
      await expect(clinicalAppointmentWorklist).not.toContainText(manifest.clinicalAppointmentPatientFamilyName!);
      await expect(clinicalAppointmentWorklist).not.toContainText(manifest.clinicalPatientId!);
      await expect(clinicalAppointmentWorklist).not.toContainText(manifest.clinicalPatientFamilyName!);
      expect(appointmentRequests.some(item =>
        item.path.endsWith("/appointments") &&
        item.method === "GET" &&
        item.providerStaffId === manifest.clinicalStaffProfileId &&
        item.tenantId === tenantAId &&
        item.hasBearerToken
      )).toBe(true);

      // Restore the original queue date before resuming the consultation journey.
      // The appointment can fall on the next hospital-local day when the fixture
      // is created near midnight; the subsequent encounter steps use queueDateLocal.
      if (await clinicalQueueDate.inputValue() !== manifest.queueDateLocal!) {
        const restoredQueueResponse = page.waitForResponse(response =>
          new URL(response.url()).origin === "http://localhost:8081" &&
          new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/queue" &&
          response.request().method() === "GET"
        );
        await clinicalQueueDate.fill(manifest.queueDateLocal!);
        expect((await restoredQueueResponse).status()).toBe(200);
        await expect(page.getByRole("article", {
          name: "Clinical queue token " + manifest.queueTokenNumber
        })).toBeVisible();
      }

      // Keep the explicit Refresh action covered as a recovery path for a later
      // date/context reload; the first seeded worklist above was auto-loaded.
      const refreshClinicalQueue = page.getByRole("button", { name: "Refresh clinical queue" });
      await expect(refreshClinicalQueue).toBeEnabled();

      const openEncounter = page.getByRole("button", {
        name: "Open encounter for queue token " + manifest.queueTokenNumber
      });
      await expect(openEncounter).toBeEnabled();
      await openEncounter.click();
      await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
      await expect(page.locator(".clinical-patient-banner"))
        .toContainText("HeapCare Scope " + manifest.patientFamilyName);
      await expect(page.locator(".clinical-patient-banner"))
        .toContainText("Date of birth: 1990-01-02");

      await page.getByLabel("I have verified the patient identity before documenting").focus();
      await page.keyboard.press("Space");
      await expect(page.getByLabel("I have verified the patient identity before documenting")).toBeChecked();
      await expect(page.locator("#clinical-chief")).toBeVisible();
      await expect(page.locator("#clinical-assessment")).toBeVisible();
      // The browser acceptance deliberately does not enter clinical content.
      // Signing must remain unavailable while required note fields are empty.
      await expect(page.getByRole("button", { name: "Review and sign" })).toBeDisabled();

      // The Local fixture closes the first synthetic visit and leaves a
      // second encounter InProgress for the same patient. Open that current
      // encounter so the previous Closed visit is offered by the Patient Chart.
      await page.keyboard.press("Tab");
      await page.locator("#clinical-queue-date").fill(manifest.clinicalQueueDateLocal!);
      const currentQueueResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/queue" &&
        response.request().method() === "GET"
      );
      await refreshClinicalQueue.click();
      expect((await currentQueueResponse).status()).toBe(200);

      await expect(page.getByRole("article", {
        name: "Clinical queue token " + manifest.clinicalQueueTokenNumber
      })).toBeVisible();
      const openCurrentEncounter = page.getByRole("button", {
        name: "Open encounter for queue token " + manifest.clinicalQueueTokenNumber
      });
      await expect(openCurrentEncounter).toBeEnabled();
      const currentEncounterResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname.endsWith(
          "/opd/queue/" + manifest.clinicalQueueEntryId + "/encounter"
        ) &&
        response.request().method() === "GET"
      );
      await openCurrentEncounter.click();
      expect((await currentEncounterResponse).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
      await expect(page.locator(".clinical-patient-banner"))
        .toContainText("CI Synthetic " + manifest.clinicalPatientFamilyName);
      await expect(page.locator(".clinical-patient-banner"))
        .toContainText("Date of birth: 1991-05-14");
      const identityConfirmation = page.getByLabel("I have verified the patient identity before documenting");
      await identityConfirmation.focus();
      await page.keyboard.press("Space");
      await expect(identityConfirmation).toBeChecked();

      // This ClinicalUser has a separate, effective Department A prescription
      // assignment from the real e-prescription acceptance fixture. The section
      // must therefore be visible after identity confirmation; without that
      // capability the component tests verify that it is omitted.
      const chartSections = page.getByRole("navigation", { name: "Patient Chart sections" });
      await expect(chartSections).toBeVisible();
      await expect(chartSections.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
      await expect(chartSections.getByRole("button", { name: "Visit history" })).toBeVisible();
      await expect(chartSections.getByRole("button", { name: "Prescriptions" })).toBeVisible();
      await chartSections.getByRole("button", { name: "Visit history" }).click();
      await expect(chartSections.getByRole("button", { name: "Visit history" })).toHaveAttribute("aria-pressed", "true");
      // Consultation controls are not mounted while the read-only history section is active.
      await expect(page.locator("#clinical-chief")).not.toBeVisible();
      await expect(page.getByRole("button", { name: "Review and sign" })).not.toBeVisible();
      const historyTimeline = page.locator(".clinical-history-panel");
      await expect(historyTimeline.getByRole("heading", { name: "OPD visit history" })).toBeVisible();
      const viewHistoricalNote = historyTimeline.getByRole("button", { name: /View encounter note from/ });
      await expect(viewHistoricalNote).toBeVisible();
      await expect(viewHistoricalNote).toHaveText("View encounter note");
      const historicalNoteUrl =
        "http://localhost:8081/api/v1/hospitals/" + manifest.hospitalAId +
        "/opd/patients/" + manifest.clinicalPatientId +
        "/clinical-history/" + manifest.clinicalHistoryEncounterId;
      let releaseHistoricalNote!: () => void;
      const historicalNoteGate = new Promise<void>(resolve => {
        releaseHistoricalNote = resolve;
      });
      await page.route(historicalNoteUrl, async route => {
        await historicalNoteGate;
        await route.continue();
      });
      const historicalNoteResponse = page.waitForResponse(response =>
        response.url() === historicalNoteUrl && response.request().method() === "GET"
      );
      await viewHistoricalNote.click();
      await expect(historyTimeline).toHaveAttribute("aria-busy", "true");
      await expect(historyTimeline.getByText("Loading previous encounter note…")).toBeVisible();
      await expect(historyTimeline.getByRole("button", { name: /Loading encounter note from/ })).toBeDisabled();
      releaseHistoricalNote();
      const historicalResponse = await historicalNoteResponse;
      await page.unroute(historicalNoteUrl);
      expect(historicalResponse.status()).toBe(200);
      await expect(historyTimeline).toHaveAttribute("aria-busy", "false");
      await expect(historyTimeline.getByText("Loading previous encounter note…")).toHaveCount(0);
      const historicalPayload = await historicalResponse.json() as {
        id: string;
        hospitalId: string;
        departmentId: string;
        status: string;
        chiefComplaint: string | null;
        assessment: string | null;
        amendments: Array<{ reason: string; content: string }>;
        [key: string]: unknown;
      };
      expect(historicalPayload.id).toBe(manifest.clinicalHistoryEncounterId);
      expect(historicalPayload.hospitalId).toBe(manifest.hospitalAId);
      expect(historicalPayload.departmentId).toBe(manifest.departmentAId);
      expect(historicalPayload.status).toBe("Closed");
      expect(historicalPayload.chiefComplaint).toBe("CI synthetic encounter fixture");
      expect(historicalPayload.assessment).toBe("Synthetic CI assessment placeholder only.");
      expect(historicalPayload.amendments).toContainEqual(expect.objectContaining({
        reason: "Synthetic CI amendment",
        content: "Synthetic amendment fixture only; not a clinical instruction."
      }));
      for (const excludedKey of [
        "patientId", "queueEntryId", "createdByIssuer", "createdBySubject",
        "signedByIssuer", "signedBySubject", "authorIssuer", "authorSubject"
      ]) {
        expect(excludedKey in historicalPayload, "Historical note response must omit " + excludedKey).toBe(false);
      }
      await expect(page.getByRole("heading", { name: "Previous encounter note" })).toBeVisible();
      const historicalPanel = page.locator(".historical-encounter-note");
      await expect(historicalPanel.getByLabel("Encounter status: Closed")).toHaveText("Closed");
      await expect(historicalPanel).toContainText("CI synthetic encounter fixture");
      await expect(historicalPanel).toContainText("Synthetic CI assessment placeholder only.");
      await expect(historicalPanel).toContainText("Append-only amendments");
      await expect(historicalPanel).toContainText("Synthetic CI amendment");
      await expect(historicalPanel).toContainText("Synthetic amendment fixture only; not a clinical instruction.");
      await expect(historicalPanel.getByRole("button", { name: /sign|save|amend/i })).toHaveCount(0);
      await expect(historicalPanel.getByRole("button", { name: "Close historical note" })).toBeVisible();
      await historicalPanel.getByRole("button", { name: "Close historical note" }).click();

      await chartSections.getByRole("button", { name: "Current consultation" }).click();
      await expect(chartSections.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator("#clinical-chief")).toBeVisible();
      await expect(page.locator("#clinical-chief")).toHaveValue("");
      await expect(page.getByRole("button", { name: "Review and sign" })).toBeDisabled();

      // ADR-022 structured diagnosis (ICD-10 / SNOMED-CT) in PatientChartLongitudinalPanel
      await expect(page.getByRole("heading", { name: /Structured diagnoses/i })).toBeVisible();
      await page.getByLabel("Terminology system").selectOption("ICD-10");
      await page.getByLabel("Diagnosis code").fill("J06.9");
      await page.getByLabel("Diagnosis display term").fill("Acute upper respiratory infection");
      const createDiagnosisResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname.endsWith("/chart/diagnoses") &&
        response.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Sign diagnosis" }).click();
      expect((await createDiagnosisResponse).status()).toBe(201);
      await expect(page.getByText("ICD-10 J06.9")).toBeVisible();
      await expect(page.getByText("Acute upper respiratory infection")).toBeVisible();
      expect(patientRequests.some(item =>
        item.method === "GET" &&
        item.path.endsWith(
          "/patients/" + manifest.clinicalPatientId + "/clinical-history/" + manifest.clinicalHistoryEncounterId
        ) &&
        item.tenantId === tenantAId &&
        item.hasBearerToken
      )).toBe(true);

      expect(queueRequests.some(item => item.tenantId === tenantAId && item.hasBearerToken)).toBe(true);
      expect(patientRequests.some(item =>
        item.method === "GET" &&
        item.path.includes("/patients/departments/" + manifest.departmentAId + "/patients/") &&
        item.tenantId === tenantAId && item.hasBearerToken
      )).toBe(true);
    } else if (roleCase.name === "PatientRegistrar") {
      // The Local acceptance harness provisions both a settled synthetic visit
      // and a separate in-progress visit awaiting invoice for this persisted identity.
      const manifest = loadBrowserUserManifest();
      expect(manifest.departmentAId).toBeTruthy();
      expect(manifest.queueEntryId).toBeTruthy();
      expect(manifest.queueDateLocal).toBeTruthy();
      expect(manifest.billingInvoiceNumber).toBeTruthy();
      expect(manifest.billingReceiptNumber).toBeTruthy();
      expect(manifest.billingPatientName).toBeTruthy();
      expect(manifest.billingPatientMrn).toBeTruthy();
      expect(manifest.clinicalQueueEntryId).toBeTruthy();
      expect(manifest.clinicalQueueTokenNumber).toBeTruthy();
      expect(manifest.clinicalQueueDateLocal).toBeTruthy();
      expect(manifest.clinicalPatientId).toBeTruthy();
      expect(manifest.clinicalPatientFamilyName).toBeTruthy();

      // Exercise the pending-invoice Overview -> Billing hand-off using the
      // real PatientRegistrar identity and its currently authorized queue.
      const billingWriteRequests: string[] = [];
      page.on("request", request => {
        const url = new URL(request.url());
        if (url.origin === "http://localhost:8081" &&
            request.method() === "POST" &&
            url.pathname.includes("/billing/")) {
          billingWriteRequests.push(url.pathname);
        }
      });

      await (await ensureTaskNavigationLinkVisible(page, "Today's work")).click();
      await expect(page.getByRole("heading", { name: "Hospital activity at a glance" })).toBeVisible();
      const pendingInvoiceResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname === `/api/v1/hospitals/${manifest.hospitalAId}/billing/visits/pending-invoice` &&
          response.request().method() === "GET" &&
          url.searchParams.get("departmentId") === manifest.departmentAId &&
          url.searchParams.get("businessDate") === manifest.clinicalQueueDateLocal;
      });
      await page.locator("#overview-department").selectOption("");
      await page.locator("#overview-department").selectOption(manifest.departmentAId!);
      const overviewBusinessDate = page.locator("#overview-date");
      if (await overviewBusinessDate.inputValue() !== manifest.clinicalQueueDateLocal!) {
        await overviewBusinessDate.fill(manifest.clinicalQueueDateLocal!);
      }
      const pendingInvoiceResponse = await pendingInvoiceResponsePromise;
      expect(pendingInvoiceResponse.status()).toBe(200);
      const pendingInvoicePage = await pendingInvoiceResponse.json() as {
        items: Array<{ tokenNumber: number; status: string; checkedInAtUtc: string }>;
      };
      expect(pendingInvoicePage.items.some(item =>
        item.tokenNumber === manifest.clinicalQueueTokenNumber &&
        item.status === "InProgress" &&
        !!item.checkedInAtUtc
      )).toBe(true);

      const pendingInvoicePanel = page.getByRole("region", { name: "Visits awaiting invoice" });
      await expect(pendingInvoicePanel).toBeVisible();
      await expect(pendingInvoicePanel).toContainText(`Token ${manifest.clinicalQueueTokenNumber}`);
      await expect(pendingInvoicePanel).toContainText("In Progress");
      await expect(pendingInvoicePanel).not.toContainText(manifest.clinicalPatientId!);
      await expect(pendingInvoicePanel).not.toContainText(manifest.clinicalPatientFamilyName!);
      const billingHandoffLink = pendingInvoicePanel.getByRole("link", {
        name: `Open billing for token ${manifest.clinicalQueueTokenNumber}`
      });
      await expect(billingHandoffLink).toHaveAttribute("href", "#billing");
      await billingHandoffLink.click();
      await expect(page).toHaveURL(/#billing$/);
      await expect(page.getByText(
        `Token #${manifest.clinicalQueueTokenNumber} from My work is selected.`
      )).toBeVisible();
      await expect(page.locator("#billing-visit")).toHaveValue(manifest.clinicalQueueEntryId!);
      expect(billingWriteRequests).toEqual([]);
      expect(manifest.appointmentDateLocal).toBeTruthy();
      expect(manifest.appointmentSessionId).toBeTruthy();
      expect(manifest.appointmentSlotStartsAtUtc).toBeTruthy();
      expect(manifest.appointmentPatientId).toBeTruthy();
      expect(manifest.appointmentPatientFamilyName).toBeTruthy();

      // Book and check in a separate synthetic appointment patient through the
      // real PatientRegistrar browser session and the live API.
      await (await ensureTaskNavigationLinkVisible(page, "Patient desk")).click();
      // Resolve the working department explicitly before selecting a patient.
      // Patient workspaces are bound to this exact scope and are cleared on a
      // real department change; do not select a patient while the department is blank.
      const departmentContext = page.locator("#department-context-select");
      await expect(departmentContext).toBeEnabled();
      await departmentContext.selectOption(manifest.departmentAId!);
      await expect(departmentContext).toHaveValue(manifest.departmentAId!);
      // The API performs a partial match against individual name fields;
      // search by the unique synthetic family name, not the combined display name.
      await page.locator("#patient-search").fill(manifest.appointmentPatientFamilyName!);
      const patientSearchResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/patients" &&
        response.request().method() === "GET"
      );
      await page.getByRole("button", { name: "Search patients" }).focus();
      await page.keyboard.press("Enter");
      expect((await patientSearchResponse).status()).toBe(200);
      const appointmentPatientResult = page.getByRole("group", { name: "Patient search results" })
        .getByRole("button").filter({ hasText: manifest.appointmentPatientFamilyName! });
      await expect(appointmentPatientResult).toHaveCount(1);
      await appointmentPatientResult.focus();
      await page.keyboard.press("Enter");

      const patientWorkspaceNavigation = page.getByRole("navigation", { name: "Open patient workspaces" });
      const appointmentPatientWorkspace = patientWorkspaceNavigation.getByRole("button", {
        name: "Open patient Browser Appointment " + manifest.appointmentPatientFamilyName,
        exact: true
      });
      await expect(patientWorkspaceNavigation).toBeVisible();
      await expect(patientWorkspaceNavigation.getByText("1 of 5")).toBeVisible();
      await expect(appointmentPatientWorkspace).toHaveAttribute("aria-pressed", "true");

      await (await ensureTaskNavigationLinkVisible(page, "Appointments")).click();
      await expect(page.getByRole("heading", { name: "Book a consultation" })).toBeVisible();
      await expect(patientWorkspaceNavigation).toBeVisible();
      await expect(appointmentPatientWorkspace).toHaveAttribute("aria-pressed", "true");
      await page.locator("#appointment-department").selectOption(manifest.departmentAId!);
      await page.locator("#appointment-date").fill(manifest.appointmentDateLocal!);

      const availabilityResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/availability-sessions" &&
        response.request().method() === "GET"
      );
      await page.getByRole("button", { name: "Find available appointments" }).focus();
      await page.keyboard.press("Enter");
      expect((await availabilityResponse).status()).toBe(200);
      const slotsResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname.endsWith("/availability-sessions/" + manifest.appointmentSessionId + "/slots") &&
        response.request().method() === "GET"
      );
      // Selecting the session triggers the slot lookup. Register the response
      // wait before the select change to avoid racing a fast local API response.
      await page.locator("#availability-session").selectOption(manifest.appointmentSessionId!);
      expect((await slotsResponse).status()).toBe(200);

      const slotLabel = new Date(manifest.appointmentSlotStartsAtUtc!).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata"
      });
      const availableSlot = page.getByRole("group", { name: "Available appointment slots" })
        .getByRole("button", { name: slotLabel + ", Available" });
      await expect(availableSlot).toBeEnabled();
      await availableSlot.focus();
      await page.keyboard.press("Enter");
      await page.locator("#appointment-reason").fill("Synthetic browser acceptance");
      const bookingResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/appointments" &&
        response.request().method() === "POST"
      );
      await page.getByRole("button", { name: "Confirm appointment" }).focus();
      await page.keyboard.press("Enter");
      const bookedResponse = await bookingResponse;
      expect(bookedResponse.status()).toBe(201);
      await expect(page.locator(".arrival-success")).toContainText("Appointment confirmed");
      await expect(page.locator(".arrival-success")).toContainText("Booked");

      const checkInResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname.includes("/appointments/") && new URL(response.url()).pathname.endsWith("/check-in") &&
        response.request().method() === "POST"
      );
      await page.locator(".arrival-success").getByRole("button", { name: "Check in patient" }).focus();
      await page.keyboard.press("Enter");
      const checkedInResponse = await checkInResponse;
      expect(checkedInResponse.status()).toBe(200);
      await expect(page.locator(".token-card")).toBeVisible();
      await expect(page.locator(".token-card")).toContainText("Waiting");

      // Patient workspace shortcuts remain available when the user moves from
      // Reception/Booking into the Queue task without re-searching the patient.
      await (await ensureTaskNavigationLinkVisible(page, "Arrival queue")).click();
      await expect(page.getByRole("heading", { name: "Department queue" })).toBeVisible();
      await expect(patientWorkspaceNavigation).toBeVisible();
      await expect(appointmentPatientWorkspace).toHaveAttribute("aria-pressed", "true");

      expect(appointmentRequests.some(item =>
        item.method === "GET" &&
        item.path.endsWith("/availability-sessions") &&
        item.tenantId === tenantAId && item.hasBearerToken
      )).toBe(true);
      expect(appointmentRequests.some(item =>
        item.method === "POST" &&
        item.path.endsWith("/appointments") &&
        item.tenantId === tenantAId && item.hasBearerToken
      )).toBe(true);
      expect(appointmentRequests.some(item =>
        item.method === "POST" &&
        item.path.includes("/appointments/") && item.path.endsWith("/check-in") &&
        item.tenantId === tenantAId && item.hasBearerToken
      )).toBe(true);

      // Continue into the settled synthetic OPD billing and receipt journey.
      await (await ensureTaskNavigationLinkVisible(page, "Billing and payments")).click();
      await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
      await page.locator("#billing-department").selectOption(manifest.departmentAId!);
      await page.locator("#billing-date").fill(manifest.queueDateLocal!);

      const queueResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname.endsWith("/queue") &&
        response.request().method() === "GET"
      );
      await page.getByRole("button", { name: "Load billable visits" }).focus();
      await page.keyboard.press("Enter");
      const liveQueueResponse = await queueResponse;
      expect(liveQueueResponse.status()).toBe(200);

      const visitSelect = page.locator("#billing-visit");
      await expect(visitSelect).toBeEnabled();
      const patientIdentityResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname.startsWith(`/api/v1/hospitals/${manifest.hospitalAId}/billing/invoices/`) &&
          url.pathname.endsWith("/patient-identity") &&
          response.request().method() === "GET";
      });
      await visitSelect.selectOption(manifest.queueEntryId!);
      const invoicePanel = page.locator(".billing-invoice");
      await expect(invoicePanel).toContainText(manifest.billingInvoiceNumber!);
      await expect(invoicePanel.locator(".invoice-status")).toHaveText("Paid");
      await expect(page.getByRole("button", { name: "View receipt" })).toHaveCount(2);

      const identityResponse = await patientIdentityResponsePromise;
      expect(identityResponse.status()).toBe(200);
      const identityBody = await identityResponse.json() as {
        patientName: string;
        medicalRecordNumber: string | null;
        [key: string]: unknown;
      };
      expect(Object.keys(identityBody).sort()).toEqual(["medicalRecordNumber", "patientName"]);
      expect(identityBody.patientName).toBe(manifest.billingPatientName);
      expect(identityBody.medicalRecordNumber).toBe(manifest.billingPatientMrn);

      const identityPanel = page.getByRole("region", { name: "Authorized patient identity" });
      await expect(identityPanel).toBeVisible();
      await expect(identityPanel).toContainText(manifest.billingPatientName!);
      await expect(identityPanel).toContainText(manifest.billingPatientMrn!);
      await expect(invoicePanel).not.toContainText(manifest.billingPatientName!);
      await expect(invoicePanel).not.toContainText(manifest.billingPatientMrn!);

      // Search the patient ledger via POST body, not a URL/query string. The
      // returned row remains limited to the selected Hospital and Department.
      const ledgerResponsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.origin === "http://localhost:8081" &&
          url.pathname === `/api/v1/hospitals/${manifest.hospitalAId}/billing/patient-ledger/search` &&
          response.request().method() === "POST";
      });
      await page.locator("#billing-patient-ledger-search").fill(manifest.billingPatientMrn!);
      await page.getByRole("button", { name: "Search ledger" }).click();
      const ledgerResponse = await ledgerResponsePromise;
      expect(ledgerResponse.status()).toBe(200);
      const ledgerRequestUrl = new URL(ledgerResponse.url());
      expect(ledgerRequestUrl.search).toBe("");
      const ledgerRequest = ledgerResponse.request().postDataJSON() as {
        searchText: string;
        departmentId: string;
        page: number;
        pageSize: number;
      };
      expect(ledgerRequest).toEqual({
        searchText: manifest.billingPatientMrn,
        departmentId: manifest.departmentAId,
        page: 1,
        pageSize: 25
      });
      const ledgerBody = await ledgerResponse.json() as {
        items: Array<{
          patientName: string;
          medicalRecordNumber: string | null;
          invoiceNumber: string;
          [key: string]: unknown;
        }>;
        pageSize: number;
      };
      expect(ledgerBody.pageSize).toBe(25);
      expect(ledgerBody.items).toContainEqual(expect.objectContaining({
        patientName: manifest.billingPatientName,
        medicalRecordNumber: manifest.billingPatientMrn,
        invoiceNumber: manifest.billingInvoiceNumber
      }));
      expect(ledgerBody.items.every(item =>
        !("dateOfBirth" in item) && !("patientId" in item) && !("phone" in item) && !("address" in item)
      )).toBe(true);
      const ledgerResults = page.getByRole("region", { name: "Patient billing ledger results" });
      await expect(ledgerResults).toHaveAttribute("aria-busy", "false");
      await expect(ledgerResults.getByRole("status")).toContainText(/Showing \d+ of \d+ matching ledger rows/);
      await expect(ledgerResults).toContainText(manifest.billingPatientName!);
      await expect(ledgerResults).toContainText(manifest.billingPatientMrn!);

      // Billing visit selection and invoice rendering must not expose patient identity.
      await expect(visitSelect).not.toContainText(manifest.patientFamilyName ?? "");
      await page.getByRole("button", { name: "View receipt" }).last().focus();
      await page.keyboard.press("Enter");
      const receiptPanel = page.locator(".billing-receipt");
      await expect(receiptPanel).toContainText(manifest.billingReceiptNumber!);
      await expect(receiptPanel).toContainText(manifest.billingInvoiceNumber!);
      await expect(receiptPanel.getByRole("button", { name: "Print receipt" })).toBeVisible();

      expect(queueRequests.some(item => item.tenantId === tenantAId && item.hasBearerToken)).toBe(true);

      // Manage a separate synthetic booked appointment through the real
      // PatientRegistrar appointment-management workspace and cancellation UI.
      expect(manifest.appointmentManagementCancelPatientId).toBeTruthy();
      expect(manifest.appointmentManagementCancelAppointmentId).toBeTruthy();
      await (await ensureTaskNavigationLinkVisible(page, "Appointments")).click();
      await expect(page.getByRole("heading", { name: "Appointment management" })).toBeVisible();
      await page.locator("#appointment-list-department").selectOption(manifest.departmentAId!);
      expect(manifest.appointmentManagementCancelDateLocal).toBeTruthy();
      const appointmentSearchFromDate = manifest.appointmentManagementCancelDateLocal!;
      const appointmentSearchToDateValue = new Date(`${appointmentSearchFromDate}T00:00:00Z`);
      appointmentSearchToDateValue.setUTCDate(appointmentSearchToDateValue.getUTCDate() + 1);
      const appointmentSearchToDate = appointmentSearchToDateValue.toISOString().slice(0, 10);
      await page.locator("#appointment-list-from-date").fill(appointmentSearchFromDate);
      await page.locator("#appointment-list-to-date").fill(appointmentSearchToDate);

      const appointmentsResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/appointments" &&
        response.request().method() === "GET" &&
        new URL(response.url()).searchParams.get("fromDate") === appointmentSearchFromDate &&
        new URL(response.url()).searchParams.get("toDate") === appointmentSearchToDate
      );
      await page.getByRole("button", { name: "Load appointments" }).focus();
      await page.keyboard.press("Enter");
      expect((await appointmentsResponse).status()).toBe(200);

      const cancellationCard = page.locator(".appointment-record").filter({
        hasText: "Patient reference · " + manifest.appointmentManagementCancelPatientId.slice(0, 8)
      });
      await expect(cancellationCard).toHaveCount(1);
      await expect(cancellationCard.locator(".appointment-status")).toHaveText("Booked");
      await expect(cancellationCard).not.toContainText(manifest.appointmentManagementCancelPatientFamilyName ?? "");

      const cancelAppointmentButton = cancellationCard.getByRole("button", { name: "Cancel appointment" });
      await expect(cancelAppointmentButton).toBeEnabled();
      await cancelAppointmentButton.focus();
      await page.keyboard.press("Enter");
      await expect(cancellationCard.getByRole("button", { name: "Confirm cancellation" })).toBeVisible();

      const cancellationResponse = page.waitForResponse(response =>
        new URL(response.url()).origin === "http://localhost:8081" &&
        new URL(response.url()).pathname === "/api/v1/hospitals/" + manifest.hospitalAId +
          "/appointments/" + manifest.appointmentManagementCancelAppointmentId + "/cancel" &&
        response.request().method() === "POST"
      );
      await cancellationCard.getByRole("button", { name: "Confirm cancellation" }).focus();
      await page.keyboard.press("Enter");
      const cancelledResponse = await cancellationResponse;
      expect(cancelledResponse.status()).toBe(200);
      await expect(cancellationCard.locator(".appointment-status")).toHaveText("Cancelled");
      await expect(page.getByText("Appointment cancelled.")).toBeVisible();
      await expect(cancellationCard.getByRole("button", { name: /Cancel appointment|Confirm cancellation/ })).toHaveCount(0);

      await patientWorkspaceNavigation.getByRole("button", {
        name: "Close patient Browser Appointment " + manifest.appointmentPatientFamilyName,
        exact: true
      }).click();
      await expect(patientWorkspaceNavigation).toHaveCount(0);
    }
  });
}


test("real Keycloak PatientRegistrar can print a settled receipt using keyboard navigation", async ({ page }) => {
  const manifest = loadBrowserUserManifest();
  const credentials = loadBrowserUserForRole("patient-registrar");
  expect(manifest.tenantAId).toBeTruthy();
  expect(manifest.hospitalAId).toBeTruthy();
  expect(manifest.departmentAId).toBeTruthy();
  expect(manifest.queueEntryId).toBeTruthy();
  expect(manifest.queueDateLocal).toBeTruthy();
  expect(manifest.billingInvoiceNumber).toBeTruthy();
  expect(manifest.billingReceiptNumber).toBeTruthy();

  await page.addInitScript(() => {
    const target = window as Window & { __heapCarePrintCount?: number };
    target.__heapCarePrintCount = 0;
    window.print = () => {
      target.__heapCarePrintCount = (target.__heapCarePrintCount ?? 0) + 1;
    };
  });
  await signInWithKeycloak(page, credentials);

  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + manifest.tenantAId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);

  // Start from the first keyboard stop and move focus into the main workspace.
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
  });
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  // Reach Billing through the actual shell tab order; do not activate it with a pointer.
  const billingLink = await ensureTaskNavigationLinkVisible(page, "Billing and payments");
  let billingFocused = false;
  for (let index = 0; index < 40 && !billingFocused; index += 1) {
    await page.keyboard.press("Tab");
    billingFocused = await billingLink.evaluate(element => element === document.activeElement);
  }
  expect(billingFocused, "PatientRegistrar must be able to reach Billing using Tab").toBe(true);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();

  await page.locator("#billing-department").selectOption(manifest.departmentAId!);
  await page.locator("#billing-date").fill(manifest.queueDateLocal!);

  const queueResponse = page.waitForResponse(response =>
    new URL(response.url()).origin === "http://localhost:8081" &&
    new URL(response.url()).pathname.endsWith("/queue") &&
    response.request().method() === "GET"
  );
  const loadVisits = page.getByRole("button", { name: "Load billable visits" });
  await loadVisits.focus();
  await expect(loadVisits).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await queueResponse).status()).toBe(200);

  const visitSelect = page.locator("#billing-visit");
  await expect(visitSelect).toBeEnabled();
  await visitSelect.selectOption(manifest.queueEntryId!);
  const invoicePanel = page.locator(".billing-invoice");
  await expect(invoicePanel).toContainText(manifest.billingInvoiceNumber!);
  await expect(invoicePanel.locator(".invoice-status")).toHaveText("Paid");
  await expect(visitSelect).not.toContainText(manifest.patientFamilyName ?? "");
  await expect(invoicePanel).not.toContainText(manifest.patientFamilyName ?? "");

  // Exercise the server-backed invoice print path in the real Keycloak/API
  // stack, not only the mocked Web print fixture.
  const printInvoice = invoicePanel.getByRole("button", { name: "Print invoice" });
  await printInvoice.focus();
  await expect(printInvoice).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await page.emulateMedia({ media: "print" });
  await expect(invoicePanel).toHaveCSS("visibility", "visible");
  await expect(invoicePanel.locator(".billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await expect(page.locator(".billing-receipt")).toHaveCount(0);
  await page.emulateMedia({ media: null });
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  const receiptButton = page.getByRole("button", { name: "View receipt" }).last();
  await receiptButton.focus();
  await expect(receiptButton).toBeFocused();
  await page.keyboard.press("Enter");
  const receiptPanel = page.locator(".billing-receipt");
  await expect(receiptPanel).toContainText(manifest.billingReceiptNumber!);
  await expect(receiptPanel).toContainText(manifest.billingInvoiceNumber!);
  await expect(receiptPanel).not.toContainText(manifest.patientFamilyName ?? "");

  // The receipt follows the focused View receipt action in DOM order, so one
  // Tab must reach Print receipt without scripting focus onto the print control.
  const printReceipt = receiptPanel.getByRole("button", { name: "Print receipt" });
  await page.keyboard.press("Tab");
  await expect(printReceipt).toBeFocused();
  const printFocus = await printReceipt.evaluate(element => {
    const style = window.getComputedStyle(element);
    return {
      focusVisible: element.matches(":focus-visible"),
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
      outlineColor: style.outlineColor
    };
  });
  expect(printFocus.focusVisible).toBe(true);
  expect(printFocus.outlineStyle).not.toBe("none");
  expect(printFocus.outlineWidth).toBeGreaterThan(0);
  expect(printFocus.outlineColor).not.toBe("rgba(0, 0, 0, 0)");

  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(2);

  await page.emulateMedia({ media: "print" });
  await expect(receiptPanel).toHaveCSS("visibility", "visible");
  await expect(receiptPanel.locator(".billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });

});

test("real Keycloak PlatformOperator can reach the control plane and close a provisioning tenant with the keyboard", async ({ page }) => {
  const credentials = loadBrowserUserForRole("platform");
  const platformRequests: Array<{ path: string; hasBearerToken: boolean }> = [];

  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081") return;
    const headers = request.headers();
    if (url.pathname.startsWith("/api/v1/platform/")) {
      platformRequests.push({
        path: url.pathname,
        hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
      });
    }
  });

  await signInWithKeycloak(page, credentials);

  // The platform identity also has one explicit FacilityViewer membership.
  // The ordinary tenant workspace is the default landing page, while the
  // separately authorized PlatformOperator capability remains available.
  await expect(page.locator(".context-tags").getByText("FacilityViewer")).toBeVisible();
  await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await ensureTaskNavigationLinkVisible(page, "Tenant lifecycle");
  await expect(page.getByRole("link", { name: "Facility and beds" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Tenant lifecycle" })).toBeVisible();

  for (const label of [
    "Patient desk",
    "Register a patient",
    "Appointments",
    "Staff and providers",
    "Arrival queue",
    "Billing and payments",
    "Team access"
  ]) {
    await expect(page.getByRole("link", { name: label })).toHaveCount(0);
  }

  // Navigate explicitly to the global platform area. A tenant membership
  // must neither hide nor replace the independent PlatformOperator surface.
  const tenantLifecycleLink = await ensureTaskNavigationLinkVisible(page, "Tenant lifecycle");
  await tenantLifecycleLink.focus();
  await expect(tenantLifecycleLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Tenant lifecycle administration" })).toBeVisible();
  await expect(page.locator("#platform-tenants").getByRole("button", { name: "Create tenant", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Registered tenants" })).toBeVisible();
  await expect.poll(
    () => platformRequests.some(item =>
      item.path === "/api/v1/platform/operator/status" && item.hasBearerToken
    )
  ).toBe(true);
  await expect.poll(
    () => platformRequests.some(item =>
      item.path === "/api/v1/platform/tenants" && item.hasBearerToken
    )
  ).toBe(true);

  const tenantName = "Keyboard Acceptance " + Date.now();
  const tenantSlug = "keyboard-acceptance-" + Date.now();
  await page.getByLabel("Tenant name *").fill(tenantName);
  await page.getByLabel("Tenant slug *").fill(tenantSlug);

  const createResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/platform/tenants" &&
      response.request().method() === "POST";
  });
  const createButton = page.getByRole("button", { name: "Create tenant", exact: true });
  await createButton.focus();
  await expect(createButton).toBeFocused();
  await page.keyboard.press("Enter");
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);
  const createdTenant = await createResponse.json() as { id: string; status: string };
  expect(createdTenant.id).toBeTruthy();
  expect(createdTenant.status).toBe("Provisioning");

  const tenantCard = page.locator("article.platform-tenant-card").filter({ hasText: tenantSlug });
  await expect(tenantCard).toBeVisible();
  await expect(tenantCard.locator(".platform-status")).toHaveText("Provisioning");

  const closeButton = tenantCard.getByRole("button", { name: "Close tenant" });
  await closeButton.focus();
  await expect(closeButton).toBeFocused();
  await page.keyboard.press("Enter");
  const confirmation = tenantCard.getByRole("group");
  await expect(confirmation).toContainText("Permanently close");
  const confirmClose = confirmation.getByRole("button", { name: "Confirm close" });

  const closeResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/platform/tenants/" + createdTenant.id + "/close" &&
      response.request().method() === "POST";
  });
  await confirmClose.focus();
  await expect(confirmClose).toBeFocused();
  await page.keyboard.press("Enter");
  const closeResponse = await closeResponsePromise;
  expect(closeResponse.status()).toBe(200);
  await expect(tenantCard.locator(".platform-status")).toHaveText("Closed");
  await expect(tenantCard).toContainText("Closed tenants are terminal and cannot be reactivated.");
});


test("real Keycloak TenantAdmin can manage physical sites and add a non-primary operating-facility location", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "This site-registry mutation journey uses the shared disposable Tenant A fixture and runs only on Chromium.");

  const manifest = loadBrowserUserManifest();
  const credentials = loadBrowserUserForRole("tenant-a-admin");
  const tenantId = manifest.tenantAId;
  const hospitalId = manifest.hospitalAId;
  expect(tenantId, "Tenant A must be present in the real-OIDC fixture").toBeTruthy();
  expect(hospitalId, "Hospital A must be present in the real-OIDC fixture").toBeTruthy();

  const apiRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean }> = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081" || !url.pathname.startsWith("/api/v1/facility-sites")) return;
    const headers = request.headers();
    apiRequests.push({
      method: request.method(),
      path: url.pathname,
      tenantId: headers["x-tenant-id"] ?? "",
      hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
    });
  });

  await signInWithKeycloak(page, credentials);
  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + tenantId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(tenantId!);
  await expect(tenantSelect).toHaveValue(tenantId!);

  const facilitiesLink = await ensureTaskNavigationLinkVisible(page, "Facility and beds");
  await facilitiesLink.focus();
  await expect(facilitiesLink).toBeFocused();
  await page.keyboard.press("Enter");

  const facilitiesSection = page.locator("#facilities");
  await expect(facilitiesSection.getByRole("heading", { name: "Facility hierarchy" })).toBeVisible();
  const registry = facilitiesSection.getByRole("region", { name: "Physical sites" });
  await expect(registry).toBeVisible();

  // TenantAdmin can edit descriptive site metadata, but the existing primary
  // Hospital compatibility mapping must remain Hospital-kind and active.
  const primarySite = registry.locator("article.facility-site-card").filter({
    hasText: /^CI Hospital Main Entrance/
  });
  await expect(primarySite).toBeVisible();
  await primarySite.getByRole("button", { name: "Edit location" }).click();
  await expect(registry.getByLabel("Site type")).toBeDisabled();
  await expect(registry.getByLabel("Site is active")).toBeDisabled();
  await registry.getByRole("button", { name: "Cancel" }).click();

  const unique = Date.now().toString();
  const siteName = "CI Browser Physical Branch " + unique;
  const siteCode = "WEB-" + unique.slice(-10);
  await registry.getByRole("button", { name: "Add site" }).click();
  await registry.getByLabel("Site name *").fill(siteName);
  await registry.getByLabel("Site code").fill(siteCode);
  await registry.getByLabel("Site type").selectOption("Branch");
  await registry.getByLabel("Parent site").selectOption(hospitalId!);

  const createSiteResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/facility-sites" &&
      response.request().method() === "POST";
  });
  await registry.getByRole("button", { name: "Create site" }).click();
  const createSiteResponse = await createSiteResponsePromise;
  expect(createSiteResponse.status()).toBe(201);
  const createdSite = await createSiteResponse.json() as { id: string; siteKind: string; parentSiteId: string | null };
  expect(createdSite.id).toBeTruthy();
  expect(createdSite.siteKind).toBe("Branch");
  expect(createdSite.parentSiteId).toBe(hospitalId);

  const createdSiteCard = registry.locator("article.facility-site-card").filter({
    hasText: siteName
  });
  await expect(createdSiteCard).toBeVisible();
  await expect(createdSiteCard).toContainText("Parent: CI Hospital Main Entrance");

  // Reuse an existing Hospital CareFacility rather than creating an operating
  // facility through the location registry. This must create only an additional
  // physical location; its existing primary mapping remains untouched.
  const operatingFacilitySelect = createdSiteCard.getByLabel(
    "Add an existing operating facility to this location"
  );
  await expect(operatingFacilitySelect.locator("option").nth(1)).toBeAttached();
  const careFacilityId = await operatingFacilitySelect.locator("option").nth(1).getAttribute("value");
  expect(careFacilityId).toBeTruthy();
  await operatingFacilitySelect.selectOption(careFacilityId!);

  const linkResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/facility-sites/" + createdSite.id + "/care-facilities" &&
      response.request().method() === "POST";
  });
  await createdSiteCard.getByRole("button", { name: "Add association" }).click();
  const linkResponse = await linkResponsePromise;
  expect(linkResponse.status()).toBe(201);
  const association = await linkResponse.json() as { careFacilityId: string; isPrimary: boolean };
  expect(association.careFacilityId).toBe(careFacilityId);
  expect(association.isPrimary).toBe(false);

  await expect(createdSiteCard).toContainText("Additional location");
  await expect(registry.getByRole("button", { name: /delete/i })).toHaveCount(0);
  await expect(registry.getByRole("button", { name: /reassign primary/i })).toHaveCount(0);

  expect(apiRequests.some(item =>
    item.method === "GET" &&
    item.path === "/api/v1/facility-sites" &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
  expect(apiRequests.some(item =>
    item.method === "POST" &&
    item.path === "/api/v1/facility-sites" &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
  expect(apiRequests.some(item =>
    item.method === "POST" &&
    item.path.endsWith("/care-facilities") &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
});

test("real Keycloak TenantAdmin can add and revoke a separately scoped role assignment with the keyboard", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "This mutation test runs only in the disposable Chromium full-stack fixture.");

  const manifest = loadBrowserUserManifest();
  const credentials = loadBrowserUserForRole("tenant-a-admin");
  const tenantId = manifest.tenantAId;
  const hospitalId = manifest.hospitalAId;
  const departmentId = manifest.departmentAId;
  const facilityViewerMembershipId = manifest.facilityViewerMembershipId;
  expect(tenantId).toBeTruthy();
  expect(hospitalId).toBeTruthy();
  expect(departmentId).toBeTruthy();
  expect(facilityViewerMembershipId).toBeTruthy();

  await signInWithKeycloak(page, credentials);
  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + tenantId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(tenantId!);

  const membershipsLink = await ensureTaskNavigationLinkVisible(page, "Team access");
  await membershipsLink.focus();
  await expect(membershipsLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "People & access" })).toBeVisible();

  // TenantMembershipManagement is mounted with the authenticated shell even
  // while its route is hidden, so its initial list request may complete before
  // navigation. Trigger an explicit refresh and wait for that deterministic GET.
  const membershipListPanel = page.locator(".membership-list-panel");
  const membershipsResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/memberships" &&
      response.request().method() === "GET" &&
      response.ok();
  });
  const refreshMemberships = membershipListPanel.getByRole("button", { name: "Refresh", exact: true });
  await expect(refreshMemberships).toBeEnabled();
  await refreshMemberships.focus();
  await expect(refreshMemberships).toBeFocused();
  await page.keyboard.press("Enter");
  const membershipPage = await membershipsResponsePromise;
  const membershipPayload = await membershipPage.json() as {
    items: Array<{ id: string; subject: string; role: string; isActive: boolean }>;
  };
  const targetMembership = membershipPayload.items.find(item =>
    item.id === facilityViewerMembershipId && item.isActive && item.role === "FacilityViewer"
  );
  expect(
    targetMembership,
    "The seeded FacilityViewer identity used by the Local API acceptance must exist in tenant A"
  ).toBeTruthy();

  const membershipCard = page.locator("article.membership-card").filter({ hasText: targetMembership!.subject });
  await expect(membershipCard).toBeVisible();
  const assignmentsResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/memberships/" + targetMembership!.id + "/role-assignments" &&
      response.request().method() === "GET";
  });
  const manageAssignments = membershipCard.getByRole("button", { name: "Manage role assignments" });
  await manageAssignments.focus();
  await expect(manageAssignments).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await assignmentsResponsePromise).status()).toBe(200);

  // This identity is seeded as a FacilityViewer member with no FacilityManager
  // assignment. Add the second role to the same membership, matching the
  // Local API acceptance fixture and ensuring the option is actually delegable.
  const initialViewerAssignment = membershipCard.locator(".membership-role-assignment-row").filter({ hasText: "FacilityViewer" });
  await expect(initialViewerAssignment).toContainText("Active");

  const roleSelect = page.locator("#assignment-role-" + targetMembership!.id);
  await expect(roleSelect).toBeEnabled();
  await expect(roleSelect.locator('option[value="FacilityManager"]')).toHaveCount(1);
  await roleSelect.selectOption("FacilityManager");
  // ScopeEditor IDs are prefixed with the specific membership ID so controls
  // remain unique when several membership cards are visible.
  const scopeType = page.locator("#assignment-create-" + targetMembership!.id + "-scope-type-0");
  await scopeType.selectOption("Department");
  const hospitalSelect = page.locator("#assignment-create-" + targetMembership!.id + "-scope-hospital-0");
  await expect(hospitalSelect).toBeEnabled();
  await hospitalSelect.selectOption(hospitalId!);
  const departmentSelect = page.locator("#assignment-create-" + targetMembership!.id + "-scope-department-0");
  await expect(departmentSelect).toBeEnabled();
  await expect(departmentSelect.locator('option[value="' + departmentId + '"]')).toHaveCount(1);
  await departmentSelect.selectOption(departmentId!);
  await page.locator("#assignment-create-reason-" + targetMembership!.id).fill(
    "Temporary department-scoped facility management"
  );

  const assignmentRefreshResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/memberships/" + targetMembership!.id + "/role-assignments" &&
      response.request().method() === "GET";
  });
  const createAssignmentResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/memberships/" + targetMembership!.id + "/role-assignments" &&
      response.request().method() === "POST";
  });
  const addAssignment = membershipCard.getByRole("button", { name: "Add role assignment" });
  await addAssignment.focus();
  await expect(addAssignment).toBeFocused();
  await page.keyboard.press("Enter");
  const createdAssignmentResponse = await createAssignmentResponse;
  expect(createdAssignmentResponse.status()).toBe(201);
  const createdAssignment = await createdAssignmentResponse.json() as { id: string; roleCode: string; status: string };
  expect(createdAssignment.roleCode).toBe("FacilityManager");
  expect(createdAssignment.status).toBe("Active");

  // The component refreshes this exact list after a successful mutation. Assert
  // the authoritative server response before relying on the rendered row; this
  // separates API visibility/scope behavior from a UI state/rendering defect.
  const refreshedAssignmentsResponse = await assignmentRefreshResponse;
  expect(refreshedAssignmentsResponse.status()).toBe(200);
  const refreshedAssignments = await refreshedAssignmentsResponse.json() as Array<{
    id: string;
    roleCode: string;
    status: string;
    reason: string;
    scopes: Array<{ scopeType: string; hospitalId: string | null; departmentId: string | null }>;
  }>;
  // The Local API verifier has already created and revoked a Manager assignment
  // on this synthetic membership. Select the fresh browser-created record by
  // its returned ID, not by role code, so historical revoked records remain visible.
  const refreshedManager = refreshedAssignments.find(item => item.id === createdAssignment.id);
  expect(refreshedManager, "The post-create assignment-list response must include the new assignment ID").toBeTruthy();
  expect(refreshedManager!.roleCode).toBe("FacilityManager");
  expect(refreshedManager!.status).toBe("Active");
  expect(refreshedManager!.reason).toBe("Temporary department-scoped facility management");
  expect(refreshedManager!.scopes).toEqual([{
    scopeType: "Department",
    hospitalId,
    departmentId
  }]);

  // The API assertion above uses the server-generated ID. In the rendered
  // workspace, select by the unique human-readable reason rather than depending
  // on the truncated diagnostic ID label.
  const managerAssignment = membershipCard.locator(".membership-role-assignment-row").filter({
    hasText: "Temporary department-scoped facility management"
  });
  await expect(managerAssignment).toHaveCount(1);
  await expect(managerAssignment).toContainText("Active");
  await expect(initialViewerAssignment).toContainText("Active");
  await expect(membershipCard.getByRole("button", { name: "Edit membership access" })).toBeDisabled();
  await expect(membershipCard).toContainText("multiple active assignments");

  const revokeRole = managerAssignment.getByRole("button", { name: "Revoke role" });
  // The assignment list refresh briefly disables lifecycle actions while the
  // component replaces its authoritative server snapshot. Wait for the action
  // to be enabled before moving focus so the keyboard assertion does not race
  // that transient disabled state.
  await expect(revokeRole).toBeEnabled();
  await revokeRole.focus();
  await expect(revokeRole).toBeFocused();
  await page.keyboard.press("Enter");
  const revokeReason = managerAssignment.getByLabel("Reason *");
  await revokeReason.fill("Temporary department-scoped facility management completed");
  const revokeResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/memberships/" + targetMembership!.id +
        "/role-assignments/" + createdAssignment.id + "/revoke" &&
      response.request().method() === "POST";
  });
  const confirmRevoke = managerAssignment.getByRole("button", { name: "Confirm revoke" });
  await confirmRevoke.focus();
  await expect(confirmRevoke).toBeFocused();
  await page.keyboard.press("Enter");
  expect((await revokeResponse).status()).toBe(200);

  await expect(managerAssignment).toContainText("Revoked");
  await expect(initialViewerAssignment).toContainText("Active");
  await expect(membershipCard.getByRole("button", { name: "Edit membership access" })).toBeEnabled();
});

test("real Keycloak TenantAdmin can create, resend and revoke a tenant invitation in People & access", async ({ page, browserName }) => {
  test.skip(
    browserName !== "chromium",
    "This invitation lifecycle journey mutates the shared synthetic tenant and runs only on Chromium."
  );

  const manifest = loadBrowserUserManifest();
  const credentials = manifest.users?.["tenant-a-admin"];
  const tenantId = manifest.tenantAId;
  expect(credentials?.username, "tenant administrator username must be provisioned").toBeTruthy();
  expect(credentials?.password, "tenant administrator password must be provisioned").toBeTruthy();
  expect(tenantId, "tenant A fixture must be provisioned").toBeTruthy();

  const invitationRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean }> = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081" || !url.pathname.startsWith("/api/v1/tenant/invitations")) return;
    const headers = request.headers();
    invitationRequests.push({
      method: request.method(),
      path: url.pathname,
      tenantId: headers["x-tenant-id"] ?? "",
      hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
    });
  });

  await signInWithKeycloak(page, credentials!);

  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + tenantId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(tenantId!);
  await expect(tenantSelect).toHaveValue(tenantId!);

  const membershipsLink = await ensureTaskNavigationLinkVisible(page, "Team access");
  await expect(membershipsLink).toBeVisible();
  await membershipsLink.focus();
  await expect(membershipsLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "People & access" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Invitations", exact: true })).toBeVisible();

  const inviteeEmail = "browser-invitation-" + Date.now() + "@heapcare.test";
  await page.getByLabel("Invitee email *").fill(inviteeEmail);
  await page.locator("#tenant-invitation-reason").fill("Verify real-Keycloak invitation UI lifecycle.");
  const roleSelect = page.locator("#invitation-role-0");
  await expect(roleSelect).toHaveValue(/.+/);

  const createResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/invitations" &&
      response.request().method() === "POST";
  });
  const createInvitation = page.getByRole("button", { name: "Create invitation" });
  await createInvitation.focus();
  await expect(createInvitation).toBeFocused();
  await page.keyboard.press("Enter");
  const createResponse = await createResponsePromise;
  expect(createResponse.status()).toBe(201);
  const createdInvitation = await createResponse.json() as {
    id: string;
    status: string;
    deliveryStatus: string;
    localSecret?: string | null;
    secretHash?: string;
  };
  expect(createdInvitation.id).toBeTruthy();
  expect(createdInvitation.status).toBe("Pending");
  expect(createdInvitation.deliveryStatus).toBe("DevelopmentHandOff");
  expect(createdInvitation.localSecret).toBeTruthy();
  expect(createdInvitation.secretHash).toBeUndefined();

  await expect(page.getByRole("status").filter({ hasText: "Invitation created. Copy the one-time development hand-off secret now." })).toBeVisible();
  const secretField = page.locator("#tenant-invitation-secret");
  await expect(secretField).toBeVisible();
  const firstSecret = await secretField.inputValue();
  expect(firstSecret.length).toBeGreaterThanOrEqual(40);

  const invitationCard = page.locator(".invitation-card").filter({ hasText: inviteeEmail });
  await expect(invitationCard).toBeVisible();
  await expect(invitationCard.locator(".membership-status")).toHaveText("Pending");
  await expect(invitationCard).toContainText("Email delivery is not configured; no email was sent.");

  const resendReason = invitationCard.getByLabel("Action reason");
  await resendReason.fill("Rotate the one-time development hand-off secret.");
  const resendResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/invitations/" + createdInvitation.id + "/resend" &&
      response.request().method() === "POST";
  });
  const resendInvitation = invitationCard.getByRole("button", { name: "Resend" });
  await resendInvitation.focus();
  await expect(resendInvitation).toBeFocused();
  await page.keyboard.press("Enter");
  const resendResponse = await resendResponsePromise;
  expect(resendResponse.status()).toBe(200);
  const resentInvitation = await resendResponse.json() as {
    id: string;
    status: string;
    deliveryStatus: string;
    localSecret?: string | null;
    secretHash?: string;
  };
  expect(resentInvitation.id).toBe(createdInvitation.id);
  expect(resentInvitation.status).toBe("Pending");
  expect(resentInvitation.deliveryStatus).toBe("DevelopmentHandOff");
  expect(resentInvitation.localSecret).toBeTruthy();
  expect(resentInvitation.secretHash).toBeUndefined();

  await expect(page.getByRole("status").filter({ hasText: "Invitation resent. Copy the new one-time development hand-off secret now." })).toBeVisible();
  const secondSecret = await secretField.inputValue();
  expect(secondSecret.length).toBeGreaterThanOrEqual(40);
  expect(secondSecret).not.toBe(firstSecret);

  await invitationCard.getByLabel("Action reason").fill("Revoke the synthetic invitation after UI acceptance.");
  const revokeResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/tenant/invitations/" + createdInvitation.id + "/revoke" &&
      response.request().method() === "POST";
  });
  const revokeInvitation = invitationCard.getByRole("button", { name: "Revoke" });
  await revokeInvitation.focus();
  await expect(revokeInvitation).toBeFocused();
  await page.keyboard.press("Enter");
  const revokeResponse = await revokeResponsePromise;
  expect(revokeResponse.status()).toBe(200);
  await expect(invitationCard.locator(".membership-status")).toHaveText("Revoked");
  await expect(page.getByText("Invitation revoked.")).toBeVisible();
  await expect(invitationCard.getByRole("button", { name: "Revoke" })).toHaveCount(0);

  expect(invitationRequests.some(item =>
    item.method === "POST" &&
    item.path === "/api/v1/tenant/invitations" &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
  expect(invitationRequests.some(item =>
    item.path === "/api/v1/tenant/invitations/" + createdInvitation.id + "/resend" &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
  expect(invitationRequests.some(item =>
    item.path === "/api/v1/tenant/invitations/" + createdInvitation.id + "/revoke" &&
    item.tenantId === tenantId &&
    item.hasBearerToken
  )).toBe(true);
});


test("real Keycloak verified clinician completes the OPD e-prescription composer lifecycle", async ({ page }) => {
  const manifest = loadBrowserUserManifest();
  const credentials = manifest.users?.["clinical-user"];
  expect(credentials?.username, "verified clinician username must be provisioned").toBeTruthy();
  expect(credentials?.password, "verified clinician password must be provisioned").toBeTruthy();
  expect(manifest.tenantAId).toBeTruthy();
  expect(manifest.hospitalAId).toBeTruthy();
  expect(manifest.departmentAId).toBeTruthy();
  expect(manifest.prescriptionQueueEntryId).toBeTruthy();
  expect(manifest.prescriptionQueueTokenNumber).toBeTruthy();
  expect(manifest.prescriptionQueueDateLocal).toBeTruthy();
  expect(manifest.prescriptionPatientFamilyName).toBeTruthy();
  expect(manifest.prescriptionCatalogueCode).toBeTruthy();

  const prescriptionRequests: Array<{ method: string; path: string; tenantId: string; hasBearerToken: boolean }> = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.origin !== "http://localhost:8081" || !url.pathname.includes("/opd/prescriptions")) return;
    const headers = request.headers();
    prescriptionRequests.push({
      method: request.method(),
      path: url.pathname,
      tenantId: headers["x-tenant-id"] ?? "",
      hasBearerToken: (headers.authorization ?? "").startsWith("Bearer ")
    });
  });

  const tenantContextResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/me/tenant-contexts" &&
      response.request().method() === "GET";
  });
  await signInWithKeycloak(page, credentials!);
  const tenantContextResponse = await tenantContextResponsePromise;
  expect(tenantContextResponse.status()).toBe(200);
  const tenantContextPage = await tenantContextResponse.json() as {
    items: Array<{
      tenantId: string;
      roleAssignments: Array<{
        status: string;
        effectiveFromUtc: string;
        effectiveUntilUtc: string | null;
        permissions: string[];
        scopes: Array<{ scopeType: string; hospitalId: string | null; departmentId: string | null }>;
      }>;
    }>;
  };
  const prescriptionContext = tenantContextPage.items.find(item => item.tenantId === manifest.tenantAId);
  expect(prescriptionContext, "verified clinician must have its active tenant context").toBeTruthy();
  expect(
    prescriptionContext!.roleAssignments.some(assignment =>
      assignment.status === "Active" &&
      assignment.permissions.includes("prescription.manage") &&
      assignment.scopes.some(scope =>
        scope.scopeType === "Department" &&
        scope.hospitalId === manifest.hospitalAId &&
        scope.departmentId === manifest.departmentAId
      )
    ),
    "tenant context must expose the department-scoped prescription assignment without promoting it to a tenant-wide role"
  ).toBe(true);

  const tenantSelect = page.locator("#tenant-select");
  await expect(tenantSelect.locator("option[value='" + manifest.tenantAId + "']")).toHaveCount(1);
  await tenantSelect.selectOption(manifest.tenantAId!);
  await expect(tenantSelect).toHaveValue(manifest.tenantAId!);
  await expect(page.locator("#hospital-select")).toHaveValue(manifest.hospitalAId!);

  await (await ensureTaskNavigationLinkVisible(page, "Clinical worklist")).click();
  await page.locator("#clinical-department").selectOption(manifest.departmentAId!);
  await page.locator("#clinical-queue-date").fill(manifest.prescriptionQueueDateLocal!);

  const queueResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname.endsWith("/queue") &&
      response.request().method() === "GET";
  });
  const refreshQueue = page.getByRole("button", { name: "Refresh clinical queue" });
  await expect(refreshQueue).toBeEnabled();
  await refreshQueue.click();
  expect((await queueResponse).status()).toBe(200);

  await expect(page.getByRole("article", {
    name: "Clinical queue token " + manifest.prescriptionQueueTokenNumber
  })).toBeVisible();
  const openEncounter = page.getByRole("button", {
    name: "Open encounter for queue token " + manifest.prescriptionQueueTokenNumber
  });
  const encounterResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname.endsWith("/opd/queue/" + manifest.prescriptionQueueEntryId + "/encounter") &&
      requestMethodIsGet(response.request().method());
  });
  await openEncounter.click();
  expect((await encounterResponse).status()).toBe(200);

  await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
  const patientBanner = page.locator(".clinical-patient-banner");
  await expect(patientBanner).toContainText(manifest.prescriptionPatientFamilyName!);
  await expect(patientBanner).toContainText("Date of birth: 1993-07-18");
  const identityConfirmation = page.getByLabel("I have verified the patient identity before documenting");
  const chartHistoryResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    const pathSegments = url.pathname.split("/").filter(Boolean);
    return url.origin === "http://localhost:8081" &&
      pathSegments.length === 8 &&
      pathSegments[0] === "api" &&
      pathSegments[1] === "v1" &&
      pathSegments[2] === "hospitals" &&
      pathSegments[3].length > 0 &&
      pathSegments[4] === "opd" &&
      pathSegments[5] === "patients" &&
      pathSegments[6].length > 0 &&
      pathSegments[7] === "prescriptions" &&
      url.searchParams.get("departmentId") === manifest.departmentAId &&
      url.searchParams.get("page") === "1" &&
      response.request().method() === "GET";
  });
  await identityConfirmation.check();
  await expect(identityConfirmation).toBeChecked();

  // This persisted clinician has a separate department-scoped prescription
  // grant. The Prescriptions section appears only for that authorized context.
  const chartSections = page.getByRole("navigation", { name: "Patient Chart sections" });
  await expect(chartSections.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
  await expect(chartSections.getByRole("button", { name: "Visit history" })).toBeVisible();
  await expect(chartSections.getByRole("button", { name: "Prescriptions" })).toBeVisible();
  await chartSections.getByRole("button", { name: "Prescriptions" }).click();
  await expect(chartSections.getByRole("button", { name: "Prescriptions" })).toHaveAttribute("aria-pressed", "true");
  expect((await chartHistoryResponse).status()).toBe(200);

  const chartHistory = page.locator(".patient-prescription-history");
  await expect(chartHistory.getByRole("heading", { name: "Prescription history" })).toBeVisible();
  await expect(chartHistory).toContainText("Signed prescription");
  await expect(chartHistory).toContainText("Cancelled prescription");
  await expect(chartHistory).not.toContainText("Draft");
  await expect(chartHistory).toContainText(
    "A pending pharmacy hand-off is not confirmation of acknowledgement or dispensing."
  );

  const workspace = page.locator(".prescription-workspace");
  await expect(workspace.getByRole("heading", { name: "Medication orders" })).toBeVisible();
  // The API acceptance fixture has already created a cancelled prescription,
  // its signed replacement and an unverified draft on this same synthetic encounter.
  // The browser journey must preserve and build on that history rather than assume an empty chart.
  await expect(workspace.locator(".prescription-history-item").first()).toBeVisible();
  await workspace.getByRole("button", { name: "New draft" }).click();

  const catalogueSelect = workspace.locator("#prescription-medication");
  await workspace.locator("#prescription-catalogue-search").fill(manifest.prescriptionCatalogueCode!);
  const catalogueSearchResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname.includes("/medications/catalogue") &&
      response.request().method() === "GET";
  });
  await workspace.getByRole("button", { name: "Search", exact: true }).click();
  expect((await catalogueSearchResponse).status()).toBe(200);
  const catalogueOption = catalogueSelect.locator("option").filter({ hasText: manifest.prescriptionCatalogueCode! });
  await expect(catalogueOption).toHaveCount(1);
  const catalogueItemId = await catalogueOption.getAttribute("value");
  expect(catalogueItemId).toBeTruthy();
  await catalogueSelect.selectOption(catalogueItemId!);
  await workspace.locator("#prescription-dose").fill("Synthetic browser test dose");
  await workspace.locator("#prescription-route").fill("Test route");
  await workspace.locator("#prescription-frequency").fill("Synthetic browser test frequency");
  await workspace.locator("#prescription-duration").fill("3");
  await workspace.locator("#prescription-quantity").fill("3");
  await workspace.locator("#prescription-instructions").fill("Synthetic browser acceptance placeholder only.");
  await workspace.getByRole("button", { name: "Add medication line" }).click();
  await expect(workspace.locator(".prescription-draft-line")).toHaveCount(1);

  const createDraftResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions" &&
      response.request().method() === "POST";
  });
  await workspace.getByRole("button", { name: "Save prescription draft" }).click();
  const createdDraftResponse = await createDraftResponse;
  expect(createdDraftResponse.status()).toBe(201);
  const createdDraft = await createdDraftResponse.json() as { id: string; status: string };
  expect(createdDraft.id).toBeTruthy();
  expect(createdDraft.status).toBe("Draft");
  await expect(workspace.getByText(/Prescription draft saved\. It remains unsigned/)).toBeVisible();
  await expect(workspace.getByRole("button", { name: "Review and sign prescription" })).toBeVisible();

  const signResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions/" + createdDraft.id + "/sign" &&
      response.request().method() === "POST";
  });
  await workspace.getByRole("button", { name: "Review and sign prescription" }).click();
  expect((await signResponse).status()).toBe(200);
  await expect(workspace.locator(".prescription-signed-panel")).toContainText("Signed");
  await expect(workspace.locator(".prescription-handoff-list")).toContainText("PrescriptionSigned");
  await expect(workspace.locator(".prescription-handoff-list")).toContainText("Pending");
  await expect(workspace.getByText(/does not confirm acknowledgement or dispensing/)).toBeVisible();

  await workspace.locator("#prescription-cancel-reason").fill("Synthetic browser acceptance cancellation; not a clinical instruction.");
  const cancelResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions/" + createdDraft.id + "/cancel" &&
      response.request().method() === "POST";
  });
  await workspace.getByRole("button", { name: "Cancel signed prescription" }).click();
  expect((await cancelResponse).status()).toBe(200);
  await expect(workspace.locator(".prescription-cancelled-panel")).toContainText("Cancelled");
  await expect(workspace.locator(".prescription-cancelled-panel")).toContainText("Synthetic browser acceptance cancellation");

  await workspace.getByRole("button", { name: "Prepare linked replacement draft" }).click();
  await expect(workspace.getByRole("heading", { name: "Replacement draft" })).toBeVisible();
  const replacementResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions" &&
      response.request().method() === "POST";
  });
  await workspace.getByRole("button", { name: "Save prescription draft" }).click();
  const replacementDraftResponse = await replacementResponse;
  expect(replacementDraftResponse.status()).toBe(201);
  const replacementDraft = await replacementDraftResponse.json() as {
    id: string;
    status: string;
    reissueOfPrescriptionId: string | null;
  };
  expect(replacementDraft.id).toBeTruthy();
  expect(replacementDraft.status).toBe("Draft");
  expect(replacementDraft.reissueOfPrescriptionId).toBe(createdDraft.id);
  await expect(workspace.getByRole("button", { name: "Review and sign prescription" })).toBeVisible();

  const replacementSignResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.origin === "http://localhost:8081" &&
      url.pathname === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions/" + replacementDraft.id + "/sign" &&
      response.request().method() === "POST";
  });
  await workspace.getByRole("button", { name: "Review and sign prescription" }).click();
  expect((await replacementSignResponse).status()).toBe(200);
  await expect(workspace.locator(".prescription-signed-panel")).toContainText("Signed");

  expect(prescriptionRequests.some(item =>
    item.method === "POST" &&
    item.path === "/api/v1/hospitals/" + manifest.hospitalAId + "/opd/prescriptions" &&
    item.tenantId === manifest.tenantAId &&
    item.hasBearerToken
  )).toBe(true);
  expect(prescriptionRequests.some(item =>
    item.method === "POST" &&
    item.path.endsWith("/" + createdDraft.id + "/sign") &&
    item.tenantId === manifest.tenantAId &&
    item.hasBearerToken
  )).toBe(true);
  expect(prescriptionRequests.some(item =>
    item.method === "POST" &&
    item.path.endsWith("/" + createdDraft.id + "/cancel") &&
    item.tenantId === manifest.tenantAId &&
    item.hasBearerToken
  )).toBe(true);
});

function requestMethodIsGet(method: string): boolean {
  return method === "GET";
}
