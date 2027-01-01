import { expect, test, type Page, type Route } from "@playwright/test";

const tenantId = "11000000-0000-4000-8000-000000000001";
const hospitalId = "22000000-0000-4000-8000-000000000001";
const departmentId = "33000000-0000-4000-8000-000000000001";
const patientId = "44000000-0000-4000-8000-000000000001";
const secondPatientId = "44000000-0000-4000-8000-000000000002";
const queueEntryId = "55000000-0000-4000-8000-000000000001";
const appointmentId = "aa000000-0000-4000-8000-000000000001";
const availabilitySessionId = "bb000000-0000-4000-8000-000000000001";
const encounterId = "66000000-0000-4000-8000-000000000001";
const serviceItemId = "77000000-0000-4000-8000-000000000001";
const invoiceId = "88000000-0000-4000-8000-000000000001";
const paymentId = "99000000-0000-4000-8000-000000000001";
const hospitalPath = "/api/v1/hospitals/" + hospitalId;
const queuePath = hospitalPath + "/queue";
const encounterPath = hospitalPath + "/opd/encounters/" + encounterId;
const queueEncounterPath = hospitalPath + "/opd/queue/" + queueEntryId + "/encounter";
const invoicePath = hospitalPath + "/billing/invoices";
const visitInvoicePath = hospitalPath + "/billing/visits/" + queueEntryId + "/invoice";
const pendingInvoicePath = hospitalPath + "/billing/visits/pending-invoice";
const paymentsPath = invoicePath + "/" + invoiceId + "/payments";

const receptionPermissions = [
  "facility.read",
  "patient.read",
  "patient.register",
  "patient.duplicate.review",
  "patient.identifier.read",
  "patient.identifier.assign",
  "queue.read",
  "queue.manage"
];
const clinicalPermissions = [
  "facility.read",
  "queue.read",
  "patient.identity.read",
  "encounter.read",
  "encounter.manage",
  "encounter.sign",
  "encounter.amend"
];
const billingPermissions = [
  "facility.read",
  "queue.read",
  "billing.invoice.read",
  "billing.invoice.manage",
  "billing.payment.manage",
  "billing.catalogue.manage",
  "billing.report.read"
];

type State = {
  role: string;
  permissions: string[];
  patientRegistered: boolean;
  queueStatus: string;
  encounter: Record<string, unknown> | null;
  invoice: Record<string, unknown> | null;
  payments: Array<Record<string, unknown>>;
  appointmentStatus: string;
  appointmentCreated: boolean;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": route.request().headers()["origin"] ?? "http://127.0.0.1:4174" },
    body: JSON.stringify(body)
  });
}

async function installSession(page: Page) {
  await page.addInitScript(({ storageKey, storedUser }) => {
    sessionStorage.setItem(storageKey, JSON.stringify(storedUser));
  }, {
    storageKey: "oidc.user:https://identity.test:compilecare-web",
    storedUser: {
      id_token: "isolated-opd-e2e-id-token",
      access_token: "isolated-opd-e2e-access-token",
      token_type: "Bearer",
      scope: "openid profile",
      profile: { iss: "https://identity.test", sub: "opd-journey-user", name: "OPD Journey Test User" },
      expires_at: 4102444800
    }
  });
}

async function installApi(
  page: Page,
  seedRegisteredPatient = false,
  initialQueueStatus = "Waiting",
  appointmentsEnabled = false,
  initialEncounterStatus: string | null = null,
  duplicateCheckResponder?: (route: Route) => Promise<void>
) {
  const state: State = {
    role: "HospitalAdmin",
    permissions: receptionPermissions,
    patientRegistered: seedRegisteredPatient,
    queueStatus: initialQueueStatus,
    encounter: null,
    invoice: null,
    payments: [],
    appointmentStatus: "Booked",
    appointmentCreated: false
  };
  if (appointmentsEnabled) {
    state.permissions = [...receptionPermissions, "appointment.read", "appointment.manage", "appointment.availability.read"];
  }
  if (initialEncounterStatus) {
    state.encounter = {
      id: encounterId,
      hospitalId,
      departmentId,
      patientId,
      queueEntryId,
      status: initialEncounterStatus,
      chiefComplaint: null,
      history: null,
      examination: null,
      assessment: null,
      plan: null,
      createdByIssuer: "https://identity.test",
      createdBySubject: "opd-journey-user",
      startedAtUtc: "2026-11-25T09:05:00Z",
      signedByIssuer: null,
      signedBySubject: null,
      signedAtUtc: null,
      closedAtUtc: null,
      cancellationReason: "Encounter cancelled before identity confirmation",
      amendments: []
    };
  }

  const patient = {
    id: patientId,
    givenName: "Asha",
    middleName: "R.",
    familyName: "Patil",
    dateOfBirth: "1990-04-12",
    hospitalId,
    registeredAtUtc: "2026-11-25T08:55:00Z"
  };
  const secondPatient = {
    id: secondPatientId,
    givenName: "Ravi",
    middleName: null,
    familyName: "Deshmukh",
    dateOfBirth: "1988-09-21",
    hospitalId,
    registeredAtUtc: "2026-11-25T08:56:00Z"
  };
  const visit = () => ({
    id: queueEntryId,
    hospitalId,
    departmentId,
    patientId,
    queueDateLocal: "2026-11-25",
    tokenNumber: 12,
    status: state.queueStatus,
    checkedInAtUtc: "2026-11-25T09:00:00Z",
    calledAtUtc: state.queueStatus === "Waiting" ? null : "2026-11-25T09:02:00Z",
    startedAtUtc: state.queueStatus === "InProgress" || state.queueStatus === "Completed" ? "2026-11-25T09:05:00Z" : null,
    completedAtUtc: state.queueStatus === "Completed" ? "2026-11-25T09:20:00Z" : null
  });
  const serviceItem = {
    id: serviceItemId,
    hospitalId,
    code: "OPD-CONSULT",
    name: "OPD Consultation",
    category: "Consultation",
    unitPrice: 500,
    isActive: true
  };
  const invoiceLine = {
    id: "aa000000-0000-4000-8000-000000000001",
    serviceCode: "OPD-CONSULT",
    description: "OPD Consultation",
    quantity: 1,
    unitPrice: 500,
    lineTotal: 500
  };
  const currentEncounter = () => state.encounter;
  const currentInvoice = () => state.invoice;
  const appointment = () => ({
    id: appointmentId,
    hospitalId,
    departmentId,
    patientId,
    providerStaffId: "cc000000-0000-4000-8000-000000000001",
    availabilitySessionId,
    slotStartsAtUtc: "2026-12-04T04:00:00Z",
    slotEndsAtUtc: "2026-12-04T04:30:00Z",
    status: state.appointmentStatus,
    reason: "OPD journey cancellation regression",
    createdAtUtc: "2026-12-03T08:00:00Z",
    rescheduledFromAppointmentId: null,
    timeZoneId: "Asia/Kolkata"
  });
  const clinicalHistoryCalls: string[] = [];
  let departments = [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }];

  await page.route("https://api.test/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();

    if (method === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": request.headers()["origin"] ?? "http://127.0.0.1:4174",
          "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
          "access-control-allow-headers": "Authorization, Content-Type, X-Tenant-ID"
        }
      });
    }

    if (method === "GET" && path === "/api/v1/me/tenant-contexts") {
      return json(route, {
        items: [{
          tenantId,
          tenantName: "HeapCare Demo Group",
          tenantSlug: "heapcare-demo",
          role: state.role,
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions: state.permissions
        }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === "/api/v1/hospitals") {
      return json(route, {
        items: [{ id: hospitalId, name: "HeapCare Demo Hospital", code: "DEMO01" }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/departments") {
      return json(route, {
        items: departments,
        page: 1,
        pageSize: 100,
        totalCount: departments.length,
        totalPages: 1
      });
    }

    if (method === "POST" && path === hospitalPath + "/patients/duplicate-candidates") {
      if (duplicateCheckResponder) return duplicateCheckResponder(route);
      return json(route, {
        evaluated: true,
        evaluationMessage: "No candidate was returned by the hospital-local duplicate check.",
        candidates: [],
        hasMoreCandidates: false
      });
    }

    if (method === "POST" && path === hospitalPath + "/patients") {
      state.patientRegistered = true;
      return json(route, patient, 201);
    }

    if (method === "POST" && path === hospitalPath + "/patients/" + patientId + "/identifiers/mrn") {
      return json(route, {
        id: "bb000000-0000-4000-8000-000000000001",
        patientId,
        hospitalId,
        type: "MRN",
        value: "CC000001",
        assignedAtUtc: "2026-11-25T08:56:00Z"
      }, 200);
    }

    if (method === "GET" && path === hospitalPath + "/patients/by-mrn/CC000001") {
      return json(route, {
        patient,
        identifier: {
          id: "bb000000-0000-4000-8000-000000000001",
          patientId,
          hospitalId,
          typeCode: "MRN",
          value: "CC000001",
          assignedAtUtc: "2026-11-25T08:56:00Z"
        }
      });
    }

    if (method === "GET" && path === hospitalPath + "/patients") {
      const query = (url.searchParams.get("query") ?? "").toLowerCase();
      const matches = !state.patientRegistered
        ? []
        : query.includes("ravi")
          ? [secondPatient]
          : [patient];
      return json(route, {
        items: matches,
        page: 1,
        pageSize: 25,
        totalCount: matches.length,
        totalPages: matches.length ? 1 : 0
      });
    }

    if (method === "GET" && path === hospitalPath + "/availability-sessions") {
      return json(route, {
        items: [{
          id: availabilitySessionId,
          hospitalId,
          departmentId,
          providerStaffId: "cc000000-0000-4000-8000-000000000001",
          providerName: "Dr Asha Provider",
          providerDesignation: "Consultant",
          localDate: url.searchParams.get("date") ?? "2026-12-04",
          startsAtUtc: "2026-12-04T04:00:00Z",
          endsAtUtc: "2026-12-04T06:00:00Z",
          slotDurationMinutes: 30,
          timeZoneId: "Asia/Kolkata",
          createdAtUtc: "2026-12-03T08:00:00Z"
        }],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/availability-sessions/" + availabilitySessionId + "/slots") {
      return json(route, [{
        startsAtUtc: "2026-12-04T04:00:00Z",
        endsAtUtc: "2026-12-04T04:30:00Z",
        isAvailable: true
      }]);
    }

    if (method === "POST" && path === hospitalPath + "/appointments") {
      state.appointmentCreated = true;
      state.appointmentStatus = "Booked";
      return json(route, appointment(), 201);
    }

    if (method === "GET" && path === hospitalPath + "/appointments") {
      const items = state.appointmentCreated ? [appointment()] : [];
      return json(route, { items, page: 1, pageSize: 25, totalCount: items.length, totalPages: items.length ? 1 : 0 });
    }

    if (method === "POST" && path === hospitalPath + "/appointments/" + appointmentId + "/check-in") {
      state.queueStatus = "Waiting";
      return json(route, visit(), 201);
    }

    if (method === "POST" && path === hospitalPath + "/appointments/" + appointmentId + "/cancel") {
      state.appointmentStatus = "Cancelled";
      return json(route, appointment());
    }

    if (method === "POST" && path === hospitalPath + "/queue/walk-ins") {
      state.queueStatus = "Waiting";
      return json(route, visit(), 201);
    }

    if (method === "GET" && path === queuePath) {
      return json(route, {
        items: state.patientRegistered ? [visit()] : [],
        page: 1,
        pageSize: 50,
        totalCount: state.patientRegistered ? 1 : 0,
        totalPages: state.patientRegistered ? 1 : 0
      });
    }

    if (method === "POST" && path === queuePath + "/" + queueEntryId + "/call") {
      state.queueStatus = "Called";
      return json(route, visit());
    }

    if (method === "POST" && (
      path === queuePath + "/" + queueEntryId + "/cancel" ||
      path === queuePath + "/" + queueEntryId + "/noshow"
    )) {
      state.queueStatus = path.endsWith("/cancel") ? "Cancelled" : "NoShow";
      return json(route, visit());
    }

    if (method === "POST" && path === queuePath + "/" + queueEntryId + "/start") {
      state.queueStatus = "InProgress";
      return json(route, visit());
    }

    if (method === "POST" && path === queuePath + "/" + queueEntryId + "/complete") {
      state.queueStatus = "Completed";
      return json(route, visit());
    }

    if (method === "GET" && path === queueEncounterPath) {
      if (!currentEncounter()) {
        return json(route, { title: "Encounter not found", detail: "No encounter exists for this queue entry.", status: 404 }, 404);
      }
      return json(route, currentEncounter());
    }

    if (method === "POST" && path === queueEncounterPath) {
      state.encounter = {
        id: encounterId,
        hospitalId,
        departmentId,
        patientId,
        queueEntryId,
        status: "InProgress",
        chiefComplaint: null,
        history: null,
        examination: null,
        assessment: null,
        plan: null,
        createdByIssuer: "https://identity.test",
        createdBySubject: "opd-journey-user",
        startedAtUtc: "2026-11-25T09:05:00Z",
        signedByIssuer: null,
        signedBySubject: null,
        signedAtUtc: null,
        closedAtUtc: null,
        cancellationReason: null,
        amendments: []
      };
      return json(route, state.encounter, 201);
    }

    if (method === "GET" && path === hospitalPath + "/patients/departments/" + departmentId + "/patients/" + patientId) {
      return json(route, patient);
    }

    if (method === "GET" && path === hospitalPath + "/opd/patients/" + patientId + "/clinical-history") {
      clinicalHistoryCalls.push(url.href);
      const encounter = currentEncounter();
      return json(route, {
        items: encounter ? [{
          id: encounterId,
          departmentId,
          departmentName: "Medicine",
          status: encounter.status,
          startedAtUtc: encounter.startedAtUtc,
          signedAtUtc: encounter.signedAtUtc ?? null,
          closedAtUtc: encounter.closedAtUtc ?? null,
          hasAmendments: Array.isArray(encounter.amendments) && encounter.amendments.length > 0
        }] : [],
        page: 1,
        pageSize: 25,
        totalCount: encounter ? 1 : 0,
        totalPages: encounter ? 1 : 0
      });
    }

    if (method === "PUT" && path === encounterPath + "/note") {
      state.encounter = { ...(state.encounter ?? {}), ...(request.postDataJSON() as object) };
      return json(route, state.encounter);
    }

    if (method === "POST" && path === encounterPath + "/sign") {
      state.encounter = {
        ...(state.encounter ?? {}),
        status: "Signed",
        signedByIssuer: "https://identity.test",
        signedBySubject: "opd-journey-user",
        signedAtUtc: "2026-11-25T09:18:00Z"
      };
      return json(route, state.encounter);
    }

    if (method === "POST" && path === encounterPath + "/close") {
      state.encounter = { ...(state.encounter ?? {}), status: "Closed", closedAtUtc: "2026-11-25T09:19:00Z" };
      return json(route, state.encounter);
    }

    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [serviceItem]);
    }

    if (method === "GET" && path === pendingInvoicePath) {
      const billable = ["InProgress", "Completed"].includes(state.queueStatus) && !currentInvoice();
      return json(route, {
        items: billable ? [{
          tokenNumber: 12,
          status: state.queueStatus,
          checkedInAtUtc: "2026-11-25T09:00:00Z"
        }] : [],
        page: 1,
        pageSize: 5,
        totalCount: billable ? 1 : 0
      });
    }

    if (method === "GET" && path === visitInvoicePath) {
      if (!currentInvoice()) return json(route, { title: "Invoice not found", status: 404 }, 404);
      return json(route, currentInvoice());
    }

    if (method === "POST" && path === invoicePath) {
      state.invoice = {
        id: invoiceId,
        hospitalId,
        queueEntryId,
        patientId,
        invoiceNumber: "INV-OPD-0001",
        issuedAtUtc: "2026-11-25T09:20:00Z",
        status: "Issued",
        subtotal: 500,
        amountPaid: 0,
        balanceDue: 500,
        lines: [invoiceLine]
      };
      return json(route, state.invoice, 201);
    }

    if (method === "GET" && path === paymentsPath) {
      return json(route, state.payments);
    }

    if (method === "POST" && path === paymentsPath) {
      const body = request.postDataJSON() as { amount: number; method: string; reference: string | null };
      const payment = {
        id: paymentId,
        invoiceId,
        receiptNumber: "RCT-OPD-0001",
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        paidAtUtc: "2026-11-25T09:22:00Z"
      };
      state.payments.push(payment);
      state.invoice = {
        ...(state.invoice ?? {}),
        status: body.amount === 500 ? "Paid" : "PartiallyPaid",
        amountPaid: body.amount,
        balanceDue: Math.max(0, 500 - body.amount)
      };
      return json(route, payment, 201);
    }

    if (method === "GET" && path === hospitalPath + "/billing/payments/" + paymentId + "/receipt") {
      const payment = state.payments[0];
      if (!payment) return json(route, { title: "Receipt not found", status: 404 }, 404);
      return json(route, {
        receiptNumber: payment.receiptNumber,
        invoiceNumber: "INV-OPD-0001",
        hospitalId,
        patientId,
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference,
        paidAtUtc: payment.paidAtUtc
      });
    }

    return json(route, {
      title: "Unexpected test API request",
      detail: method + " " + path + " is not mocked by this browser test",
      status: 501
    }, 501);
  });

  return {
    setRole: (role: string) => { state.role = role; },
    setPermissions: (permissions: string[]) => { state.permissions = permissions; },
    setDepartments: (value: typeof departments) => { departments = value; },
    getClinicalHistoryCalls: () => [...clinicalHistoryCalls]
  };
}

async function assertNoHorizontalOverflow(page: Page) {
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(documentWidth).toBeLessThanOrEqual(375);
}

test("patient registration ignores a late duplicate review after the input changes", async ({ page }) => {
  let signalDuplicateCheckStarted: () => void = () => {};
  let releaseDuplicateCheck: () => void = () => {};
  const duplicateCheckStarted = new Promise<void>(resolve => { signalDuplicateCheckStarted = resolve; });
  const duplicateCheckRelease = new Promise<void>(resolve => { releaseDuplicateCheck = resolve; });

  await installSession(page);
  await installApi(page, false, "Waiting", false, null, async route => {
    signalDuplicateCheckStarted();
    await duplicateCheckRelease;
    return json(route, {
      evaluated: true,
      evaluationMessage: "No candidate was returned by the hospital-local duplicate check.",
      candidates: [],
      hasMoreCandidates: false
    });
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Register a patient", exact: true }).click();
  await page.getByLabel("Given name *").fill("Asha");
  await page.getByRole("button", { name: "Check for possible duplicates" }).click();
  await duplicateCheckStarted;

  await expect(page.getByRole("button", { name: "Checking…" })).toBeVisible();
  await page.getByLabel("Given name *").fill("Ravi");
  releaseDuplicateCheck();

  await expect(page.getByText("Duplicate review completed")).toHaveCount(0);
  await expect(page.getByText("No candidate was returned by the hospital-local duplicate check.")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Check for possible duplicates" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Register patient" })).toBeDisabled();
  await expect(page.getByRole("checkbox", { name: /I reviewed the result/ })).toHaveCount(0);
});

test("staff-assisted OPD journey connects patient registration, walk-in, clinical sign-off and billing", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installSession(page);
  const api = await installApi(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Outpatient patient journey" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Outpatient patient journey" }).getByText("Find an existing patient or register a new one")).toBeVisible();
  await expect(page.getByRole("region", { name: "Outpatient patient journey" }).getByText("Current step")).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "Register a patient", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Register a patient" })).toBeVisible();
  await page.getByLabel("Given name *").fill("Asha");
  await page.getByLabel("Middle name").fill("R.");
  await page.getByLabel("Family name").fill("Patil");
  await page.getByLabel("Date of birth (if known)").fill("1990-04-12");
  await page.getByRole("button", { name: "Check for possible duplicates" }).click();
  await expect(page.getByText("Duplicate review completed")).toBeVisible();
  await page.getByRole("checkbox", { name: /I reviewed the result/ }).check();
  await page.getByRole("button", { name: "Register patient" }).click();
  await expect(page.getByText(/MRN CC000001 was assigned/)).toBeVisible();
  await expect(page.getByText("New patient registered")).toBeVisible();
  await expect(page.getByText(/already selected in this session/)).toBeVisible();
  await page.getByRole("link", { name: "Return to Reception and continue" }).click();
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  const openPatients = page.getByRole("navigation", { name: "Open patient workspaces" });
  const selectedPatientTab = openPatients.getByRole("button", { name: "Open patient Asha R. Patil" });
  await expect(selectedPatientTab).toHaveAttribute("aria-pressed", "true");
  await expect(selectedPatientTab).toContainText("Current");
  await expect(page.getByLabel("Patient name")).toHaveValue("");
  await expect(page.getByRole("region", { name: "Outpatient patient journey" }).getByText("Existing patient selected")).toBeVisible();
  await expect(page.getByRole("link", { name: "Book an appointment" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Register a walk-in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Book appointment with selected patient" })).toHaveCount(0);

  await page.getByRole("link", { name: "Register a walk-in" }).click();
  await expect(page.getByRole("heading", { name: "Department queue" })).toBeVisible();
  await page.getByRole("button", { name: "Add to queue" }).click();
  await expect(page.locator(".token-card")).toContainText("12");
  await expect(page.getByRole("region", { name: "Outpatient patient journey" }).getByText("Walk-in added")).toBeVisible();
  await expect(page.getByRole("region", { name: "Outpatient patient journey" }).getByText("Token 12 · Last recorded: Waiting")).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await expect(page.getByRole("button", { name: "Call" })).toBeVisible();
  await page.getByRole("button", { name: "Call" }).click();
  await expect(page.getByRole("button", { name: "Start consultation" })).toBeVisible();
  await page.getByRole("button", { name: "Start consultation" }).click();
  await expect(page.locator(".queue-status-inprogress")).toBeVisible();

  api.setPermissions(clinicalPermissions);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Clinical worklist" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Refresh clinical queue" }).click();
  await page.getByRole("button", { name: /Open encounter for queue token \d+/ }).click();
  await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
  await expect(page.locator(".encounter-heading .queue-status")).toHaveText("In progress");
  // The encounter start instant is UTC; the UI must display the configured
  // hospital-local time (Asia/Kolkata), independent of the browser timezone.
  await expect(page.getByText("Started 25 Nov 2026, 2:35 pm")).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await expect(page.getByRole("navigation", { name: "Patient Chart sections" })).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "OPD visit history" })).not.toBeVisible();
  expect(api.getClinicalHistoryCalls()).toHaveLength(0);
  await page.getByRole("checkbox", { name: /I have verified the patient identity/ }).check();

  const chartSections = page.getByRole("navigation", { name: "Patient Chart sections" });
  await expect(chartSections.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
  await expect(chartSections.getByRole("button", { name: "Visit history" })).toBeVisible();
  // The baseline ClinicalUser intentionally has no prescription capabilities.
  await expect(chartSections.getByRole("button", { name: "Prescriptions" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "OPD visit history" })).not.toBeVisible();
  await expect(page.getByLabel("Chief complaint *")).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await chartSections.getByRole("button", { name: "Visit history" }).click();
  await expect(page.getByRole("heading", { name: "Visit history", exact: true })).toBeVisible();
  await expect(page.locator(".clinical-history-item")).toContainText("Medicine");
  await expect(page.locator(".clinical-history-item")).toContainText("In progress");
  expect(api.getClinicalHistoryCalls()).toHaveLength(1);
  expect(api.getClinicalHistoryCalls()[0]).toContain("departmentId=" + departmentId);

  await chartSections.getByRole("button", { name: "Current consultation" }).click();
  await expect(page.getByRole("heading", { name: "Current consultation" })).toBeVisible();
  await page.getByLabel("Chief complaint *").fill("Intermittent headache");
  await page.getByLabel("Assessment *").fill("Assessment recorded for test journey");
  await page.getByRole("button", { name: "Review and sign" }).click();
  await expect(page.getByText("Encounter signed. The original note is now read-only.")).toBeVisible();
  await page.getByRole("button", { name: "Close encounter" }).click();
  await expect(page.getByText("Encounter closed.")).toBeVisible();

  api.setPermissions(receptionPermissions);
  await page.reload();
  await page.getByRole("link", { name: "Arrival queue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Arrival queue" })).toBeVisible();
  await page.getByRole("button", { name: "Refresh queue" }).click();
  await expect(page.getByRole("button", { name: "Complete" })).toBeVisible();
  await page.getByRole("button", { name: "Complete" }).click();
  await expect(page.locator(".queue-status-completed")).toBeVisible();

  api.setPermissions(billingPermissions);
  await page.reload();
  const hospitalOperations = page.locator(".nav-group").filter({
    has: page.getByText("Hospital operations", { exact: true })
  });
  await expect(hospitalOperations).toBeVisible();
  const hospitalOperationsToggle = hospitalOperations.getByRole("button", { name: "Hospital operations" });
  if ((await hospitalOperationsToggle.getAttribute("aria-expanded")) !== "true") {
    await hospitalOperationsToggle.click();
  }
  await expect(hospitalOperationsToggle).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Billing and payments", exact: true }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "Load billable visits" }).click();
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByRole("heading", { name: "INV-OPD-0001" })).toBeVisible();
  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("UPI");
  await page.getByLabel("Reference (optional)").fill("OPD-JOURNEY-UPI");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await expect(page.locator(".invoice-status")).toHaveText("Paid");
});

test("switching the active patient clears the previous patient's appointment reason draft", async ({ page }) => {
  await installSession(page);
  await installApi(page, true, "Waiting", true);

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  await page.getByRole("link", { name: "Book an appointment" }).click();
  await page.getByRole("button", { name: "Find available appointments" }).click();
  await page.getByLabel("Provider availability").selectOption(availabilitySessionId);
  await page.getByRole("button", { name: /09:30.*Available/ }).click();
  const reason = page.getByLabel("Visit reason (optional)");
  await expect(reason).toBeVisible();
  await reason.fill("Follow-up for the previous patient");

  const currentTabs = page.getByRole("navigation", { name: "Open patient workspaces" });
  const currentPatientTab = currentTabs.getByRole("button", { name: "Open patient Asha R. Patil" });
  await expect(currentPatientTab).toHaveAttribute("aria-pressed", "true");
  await currentPatientTab.click();
  await expect(reason).toHaveValue("Follow-up for the previous patient");

  await page.getByRole("link", { name: "Patient desk", exact: true }).click();
  await page.getByLabel("Patient name").fill("Ravi");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  const tabs = page.getByRole("navigation", { name: "Open patient workspaces" });
  await expect(tabs.getByRole("button", { name: "Open patient Ravi Deshmukh" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Book an appointment" }).click();
  await expect(page.getByRole("region", { name: "Selected patient for appointment booking" })).toContainText("Ravi Deshmukh");
  await page.getByRole("button", { name: "Find available appointments" }).click();
  await page.getByLabel("Provider availability").selectOption(availabilitySessionId);
  await page.getByRole("button", { name: /09:30.*Available/ }).click();
  await expect(page.getByLabel("Visit reason (optional)")).toHaveValue("");
});

test("switching patient tabs preserves the department queue and clears its unsaved action reason", async ({ page }) => {
  await installSession(page);
  await installApi(page, true, "Waiting");

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  await page.getByLabel("Patient name").fill("Ravi");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  const tabs = page.getByRole("navigation", { name: "Open patient workspaces" });
  await expect(tabs.getByRole("button", { name: "Open patient Ravi Deshmukh" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("link", { name: "Arrival queue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Arrival queue" })).toBeVisible();

  const queueRow = page.getByRole("article", { name: "Queue token 12" });
  await expect(queueRow).toBeVisible();
  const reason = page.getByLabel("Reason for cancellation or no-show (required for those actions)");
  await expect(reason).toBeVisible();
  await reason.fill("Cancellation request recorded for the queue action");

  await tabs.getByRole("button", { name: "Open patient Asha R. Patil" }).click();
  await expect(tabs.getByRole("button", { name: "Open patient Asha R. Patil" })).toHaveAttribute("aria-pressed", "true");
  await expect(queueRow).toBeVisible();
  await expect(reason).toHaveValue("");
});

test("cancelling a booked appointment updates the selected patient journey and enables a replacement", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installSession(page);
  await installApi(page, true, "Waiting", true);

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  await page.getByRole("link", { name: "Book an appointment" }).click();
  await expect(page.getByRole("heading", { name: "Book a consultation" })).toBeVisible();
  await page.getByRole("button", { name: "Find available appointments" }).click();
  await page.getByLabel("Provider availability").selectOption(availabilitySessionId);
  await page.getByRole("button", { name: /09:30.*Available/ }).click();
  await page.getByLabel("Visit reason (optional)").fill("Follow-up");
  await page.getByRole("button", { name: "Confirm appointment" }).click();
  await expect(page.getByRole("button", { name: "Appointment confirmed" })).toBeVisible();

  await page.getByRole("button", { name: "Load appointments" }).click();
  await expect(page.locator(".appointment-record")).toContainText("Patient reference · 44000000 · Provider · cc000000");
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await page.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(page.getByText("Appointment cancelled.", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Patient desk", exact: true }).click();
  const receptionJourney = page.getByRole("region", { name: "Outpatient patient journey" });
  const stoppedVisit = receptionJourney.locator(".patient-journey-step-stopped");
  await expect(stoppedVisit).toHaveCount(1);
  await expect(stoppedVisit).toContainText("Appointment or walk-in");
  await expect(stoppedVisit).toContainText("Appointment cancelled");
  await expect(receptionJourney.getByRole("link", { name: "Book another appointment" })).toBeVisible();
  await expect(receptionJourney.getByRole("link", { name: "Register a walk-in" })).toBeVisible();
  await assertNoHorizontalOverflow(page);

  await page.getByRole("link", { name: "Appointments", exact: true }).click();
  await expect(page.locator(".appointment-section .arrival-success")).toContainText("Appointment cancelled");
  await page.getByRole("button", { name: "Find available appointments" }).click();
  await page.getByLabel("Provider availability").selectOption(availabilitySessionId);
  await page.getByRole("button", { name: /09:30.*Available/ }).click();
  await expect(page.getByRole("button", { name: "Confirm appointment" })).toBeEnabled();
});

test("appointment check-in shows last-recorded queue status and an authorized queue hand-off", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installSession(page);
  await installApi(page, true, "Waiting", true);

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  await page.getByRole("link", { name: "Book an appointment" }).click();
  await expect(page.getByRole("heading", { name: "Book a consultation" })).toBeVisible();
  await page.getByRole("button", { name: "Find available appointments" }).click();
  await page.getByLabel("Provider availability").selectOption(availabilitySessionId);
  await page.getByRole("button", { name: /09:30.*Available/ }).click();
  await page.getByRole("button", { name: "Confirm appointment" }).click();
  await expect(page.locator(".appointment-section .arrival-success")).toContainText("Appointment confirmed");

  await page.getByRole("button", { name: "Check in patient" }).click();
  await expect(page.getByRole("button", { name: "Checked in" })).toBeDisabled();

  const journey = page.getByRole("region", { name: "Outpatient patient journey" });
  await expect(journey.getByText("The last recorded queue status is Waiting. Open the department queue to refresh its current status before taking the next action.")).toBeVisible();
  await expect(page.locator(".appointment-section .token-card")).toContainText("Last recorded: Waiting");
  await expect(page.getByRole("link", { name: "View department queue" })).toHaveAttribute("href", "/queue#queue");
  await expect(page.getByRole("link", { name: "Register a walk-in instead" })).toHaveCount(0);
  await assertNoHorizontalOverflow(page);
});

test("cancelling a walk-in updates the selected patient journey to a stopped state", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await installSession(page);
  await installApi(page, true);

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  await page.getByRole("button", { name: "Search patients" }).click();
  await expect(page.locator(".patient-result-selectable")).toHaveCount(1);
  await page.locator(".patient-result-selectable").click();

  await page.getByRole("link", { name: "Register a walk-in" }).click();
  await expect(page.getByRole("heading", { name: "Arrival queue" })).toBeVisible();
  await page.getByRole("button", { name: "Add to queue" }).click();

  const journey = page.getByRole("region", { name: "Outpatient patient journey" });
  await expect(journey.getByText("Token 12 · Last recorded: Waiting")).toBeVisible();
  await page.getByLabel("Reason for cancellation or no-show (required for those actions)").fill("Patient requested cancellation");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();

  await expect(journey.getByText("Token 12 · Last recorded: Cancelled")).toBeVisible();
  const stoppedStep = journey.locator(".patient-journey-step-stopped");
  await expect(stoppedStep).toHaveCount(1);
  await expect(stoppedStep).toContainText("Stopped");
  await expect(stoppedStep).not.toHaveAttribute("aria-current", "step");
  await assertNoHorizontalOverflow(page);
});

test("PatientRegistrar sees only the matched hospital MRN in the Reception result", async ({ page }) => {
  await installSession(page);
  const api = await installApi(page, true);
  api.setRole("PatientRegistrar");

  await page.goto("/reception#reception");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Search by").selectOption("mrn");
  await page.getByLabel("Medical record number (MRN)").fill("CC000001");
  await page.getByRole("button", { name: "Search patients" }).click();

  const result = page.locator(".patient-result-selectable");
  await expect(result).toHaveCount(1);
  await expect(result.locator(".patient-result-mrn")).toHaveText("Hospital MRN: CC000001");

  // Switching away from exact MRN search clears the returned identifier immediately.
  await page.getByLabel("Search by").selectOption("name");
  await expect(page.locator(".patient-result-mrn")).toHaveCount(0);
});

test("reception patient search supports keyboard selection with a visible focus indicator", async ({ page }) => {
  await installSession(page);
  await installApi(page, true);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByLabel("Patient name").fill("Asha");
  const searchButton = page.getByRole("button", { name: "Search patients" });
  await searchButton.click();

  const patientResult = page.locator(".patient-result-selectable");
  await expect(patientResult).toHaveCount(1);
  await page.keyboard.press("Tab");

  await expect(patientResult).toBeFocused();
  const focus = await patientResult.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(focus.style).toBe("solid");
  expect(focus.width).toBe("3px");

  await page.keyboard.press("Enter");
  await expect(patientResult).toHaveAttribute("aria-pressed", "true");
  await expect(patientResult).toHaveClass(/patient-result-active/);
});

test("ClinicalUser can open an OPD encounter from the clinical queue using keyboard navigation", async ({ page }) => {
  await installSession(page);
  const api = await installApi(page, true, "InProgress");
  api.setPermissions(clinicalPermissions);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Clinical worklist" })).toBeVisible();

  const refreshButton = page.getByRole("button", { name: "Refresh clinical queue" });
  await refreshButton.click();
  const openEncounterButton = page.getByRole("button", { name: /Open encounter for queue token \d+/ });
  await expect(openEncounterButton).toBeVisible();
  await page.keyboard.press("Tab");

  await expect(openEncounterButton).toBeFocused();
  const focus = await openEncounterButton.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(focus.style).toBe("solid");
  expect(focus.width).toBe("3px");

  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I have verified the patient identity/ })).toBeVisible();
});

test("ClinicalUser sees a cancelled encounter as stopped before identity confirmation", async ({ page }) => {
  await installSession(page);
  const api = await installApi(page, true, "InProgress", false, "Cancelled");
  api.setPermissions(clinicalPermissions);

  const encounterCreateRequests: string[] = [];
  page.on("request", request => {
    if (request.method() === "POST" && new URL(request.url()).pathname === queueEncounterPath) {
      encounterCreateRequests.push(request.url());
    }
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Clinical worklist" })).toBeVisible();
  await page.getByRole("button", { name: "Refresh clinical queue" }).click();
  const openEncounterButton = page.getByRole("button", { name: /Open encounter for queue token \d+/ });
  await expect(openEncounterButton).toBeVisible();
  await openEncounterButton.click();

  const journey = page.getByRole("region", { name: "Clinical consultation journey" });
  await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /I have verified the patient identity/ })).toBeVisible();
  await expect(journey.getByText("Identity confirmation required")).toBeVisible();
  await expect(journey.locator(".clinical-journey-step-stopped")).toContainText("Consultation note");
  await expect(journey.locator(".clinical-journey-step-stopped")).toContainText("Unsigned encounter cancelled; editing and signing are unavailable");
  await expect(journey.getByText(
    "This unsigned encounter is cancelled. Do not continue editing or signing it. Patient identity confirmation is still required before viewing chart details."
  )).toBeVisible();
  expect(encounterCreateRequests).toHaveLength(0);
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Review and sign" })).toHaveCount(0);
});

test("reception can call a waiting token and start consultation using the keyboard", async ({ page }) => {
  await installSession(page);
  await installApi(page, true, "Waiting");

  const queueReadRequests: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname === queuePath) {
      queueReadRequests.push(request.url());
    }
  });
  const overviewQueueResponse = page.waitForResponse(response =>
    response.request().method() === "GET" &&
    new URL(response.url()).pathname === queuePath
  );

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await overviewQueueResponse;
  const queueReadsBeforeOpening = queueReadRequests.length;
  await page.getByRole("link", { name: "Arrival queue", exact: true }).click();

  const department = page.locator("#queue-department");
  await expect(department).toBeVisible();
  if (await department.inputValue() !== departmentId) {
    await department.selectOption(departmentId);
  }

  // QueueWorkspace auto-loads once for this Department/date context. Verify it
  // remains idle instead of issuing repeated reads after queueLoading changes.
  const call = page.getByRole("button", { name: "Call" });
  await expect(call).toBeVisible();
  await page.waitForTimeout(1100);
  expect(queueReadRequests.length - queueReadsBeforeOpening).toBe(1);
  await call.focus();
  await expect(call).toBeFocused();
  const callFocus = await call.evaluate(element => getComputedStyle(element).outlineWidth);
  expect(callFocus).toBe("3px");
  await page.keyboard.press("Enter");
  await expect(page.locator(".queue-status-called")).toBeVisible();

  const start = page.getByRole("button", { name: "Start consultation" });
  await expect(start).toBeVisible();
  await start.focus();
  await expect(start).toBeFocused();
  const startFocus = await start.evaluate(element => getComputedStyle(element).outlineWidth);
  expect(startFocus).toBe("3px");
  await page.keyboard.press("Enter");
  await expect(page.locator(".queue-status-inprogress")).toBeVisible();
});

test("reception can complete duplicate review and patient MRN registration using the keyboard", async ({ page }) => {
  await installSession(page);
  await installApi(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  await page.getByRole("link", { name: "Register a patient", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Register a patient" })).toBeVisible();

  const givenName = page.getByLabel("Given name *");
  await givenName.focus();
  await page.keyboard.type("Asha");
  const middleName = page.getByLabel("Middle name");
  await middleName.focus();
  await page.keyboard.type("R.");
  const familyName = page.getByLabel("Family name");
  await familyName.focus();
  await page.keyboard.type("Patil");
  const dateOfBirth = page.getByLabel("Date of birth (if known)");
  await dateOfBirth.focus();
  await page.keyboard.type("1990-04-12");

  const duplicateCheck = page.getByRole("button", { name: "Check for possible duplicates" });
  await duplicateCheck.focus();
  const focus = await duplicateCheck.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(focus.style).toBe("solid");
  expect(focus.width).toBe("3px");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Duplicate review completed")).toBeVisible();

  const acknowledgment = page.getByRole("checkbox", { name: /I reviewed the result/ });
  await acknowledgment.focus();
  await page.keyboard.press("Space");
  await expect(acknowledgment).toBeChecked();

  const register = page.getByRole("button", { name: "Register patient" });
  await register.focus();
  await expect(register).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page.getByText(/MRN CC000001 was assigned/)).toBeVisible();
});

test("hospital overview stays readable without horizontal overflow on phone and tablet viewports", async ({ page }) => {
  await installSession(page);
  const api = await installApi(page, true);
  api.setPermissions([
    ...receptionPermissions,
    "appointment.read",
    "billing.report.read"
  ]);

  // The shared OPD fixture handles authentication, hospital context and queue
  // requests. Add only the dashboard-specific read endpoints for this scenario.
  await page.route("https://api.test/**", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname === hospitalPath + "/appointments") {
      return json(route, { items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
    }
    if (request.method() === "GET" && url.pathname === hospitalPath + "/billing/reports/daily-collection") {
      return json(route, {
        businessDate: "2026-11-26",
        timeZoneId: "Asia/Kolkata",
        totalCollected: 2500,
        byMethod: { Cash: 1500, UPI: 1000 },
        paymentCount: 5
      });
    }
    return route.fallback();
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#overview");
  await expect(page.getByRole("heading", { name: "Hospital activity at a glance" })).toBeVisible();
  await expect(page.getByText("₹2,500").first()).toBeVisible();

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1024, height: 768 }
  ]) {
    await page.setViewportSize(viewport);
    const layout = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      mainWidth: document.querySelector("main")?.getBoundingClientRect().width ?? 0,
      sidebarWidth: document.querySelector("aside")?.getBoundingClientRect().width ?? 0,
      metricColumns: getComputedStyle(document.querySelector(".overview-metrics")!).gridTemplateColumns
    }));

    expect(layout.documentWidth, `document overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.bodyWidth, `body overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.mainWidth, `main overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(layout.viewportWidth);
    expect(layout.sidebarWidth, `sidebar overflow at ${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(layout.viewportWidth);
    if (viewport.width <= 600) {
      expect(layout.metricColumns.trim().split(/\s+/)).toHaveLength(1);
    }
  }
});


test("authenticated HospitalAdmin workspace keeps visible controls accessible by name and label", async ({ page }) => {
  await installSession(page);
  await installApi(page);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Patient desk" })).toBeVisible();
  const main = page.getByRole("main");
  await expect(main).toHaveCount(1);

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(main).toBeFocused();

  const unnamedControls = await page.locator("main button:visible, main a[href]:visible").evaluateAll(elements =>
    elements
      .filter(element =>
        !element.getAttribute("aria-label") &&
        !element.getAttribute("aria-labelledby") &&
        !element.getAttribute("title") &&
        !(element.textContent ?? "").trim()
      )
      .map(element => element.outerHTML.slice(0, 180))
  );
  expect(unnamedControls, "authenticated interactive controls must have accessible names").toEqual([]);

  const unlabeledFields = await page.locator("main input:visible, main select:visible, main textarea:visible").evaluateAll(elements =>
    elements
      .filter(element =>
        !((element as HTMLInputElement).labels?.length) &&
        !element.getAttribute("aria-label") &&
        !element.getAttribute("aria-labelledby")
      )
      .map(element => element.outerHTML.slice(0, 180))
  );
  expect(unlabeledFields, "authenticated form fields must have associated labels").toEqual([]);
});


test("authenticated workspace controls remain accessible across all persisted tenant roles", async ({ page }) => {
  await installSession(page);
  const api = await installApi(page);

  api.setDepartments([
    { id: departmentId, hospitalId, name: "Medicine", code: "MED" },
    { id: "33000000-0000-4000-8000-000000000002", hospitalId, name: "Cardiology", code: "CARD" }
  ]);

  const roleProfiles = [
    {
      role: "HospitalAdmin",
      permissions: [
        ...receptionPermissions,
        "facility.write",
        "facility.delete",
        "membership.manage",
        "audit.read",
        "patient.identity.read",
        "appointment.read",
        "appointment.manage",
        "appointment.availability.read",
        "appointment.availability.manage",
        "staff.read",
        "staff.manage",
        "billing.catalogue.manage",
        "billing.invoice.read",
        "billing.invoice.manage",
        "billing.payment.manage",
        "billing.report.read"
      ]
    },
    { role: "FacilityManager", permissions: ["facility.read", "facility.write"] },
    { role: "FacilityViewer", permissions: ["facility.read"] },
    {
      role: "PatientRegistrar",
      permissions: [
        ...receptionPermissions,
        "appointment.read",
        "appointment.manage",
        "billing.invoice.read",
        "billing.invoice.manage",
        "billing.payment.manage",
        "billing.report.read"
      ]
    },
    { role: "ClinicalUser", permissions: clinicalPermissions }
  ];

  for (let index = 0; index < roleProfiles.length; index++) {
    const profile = roleProfiles[index];
    api.setRole(profile.role);
    api.setPermissions(profile.permissions);

    // Reset the route as well as the stubbed membership so each profile
    // exercises its own role-derived default workspace rather than inheriting
    // the previous profile's deep link.
    await page.goto("/");

    const primaryNavigation = page.getByRole("navigation", { name: "Primary navigation" });
    if (profile.role === "HospitalAdmin") {
      const departmentSelector = page.getByRole("combobox", { name: "Working department" });
      await expect(departmentSelector).toBeVisible();
      await expect(departmentSelector).toBeEnabled();
      const departmentSelectionKey =
        "heapcare.workspace.departmentId." +
        encodeURIComponent(JSON.stringify([tenantId, hospitalId, "https://identity.test", "opd-journey-user"]));
      await departmentSelector.selectOption("33000000-0000-4000-8000-000000000002");
      await expect(page.getByText("Department: Cardiology")).toBeVisible();
      await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), departmentSelectionKey))
        .toBe("33000000-0000-4000-8000-000000000002");
      await page.reload();
      await expect(page.getByRole("combobox", { name: "Working department" }))
        .toHaveValue("33000000-0000-4000-8000-000000000002");
      await expect(page.getByText("Department: Cardiology")).toBeVisible();
      await page.getByRole("combobox", { name: "Working department" }).selectOption(departmentId);
      await expect(page.getByText("Department: Medicine")).toBeVisible();

      const patientJourney = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Patient journey", { exact: true })
      });
      await expect(patientJourney).toBeVisible();
      const patientJourneyToggle = patientJourney.getByRole("button", { name: "Patient journey" });
      await expect(patientJourneyToggle).toBeVisible();
      if ((await patientJourneyToggle.getAttribute("aria-expanded")) !== "true") {
        await patientJourneyToggle.click();
      }
      await expect(patientJourneyToggle).toHaveAttribute("aria-expanded", "true");
      await expect(patientJourney.getByRole("link", { name: "Patient desk", exact: true })).toBeVisible();
      await expect(patientJourney.getByRole("link", { name: "Register a patient", exact: true })).toBeVisible();
      await expect(patientJourney.getByRole("link", { name: "Appointments", exact: true })).toBeVisible();
      await expect(patientJourney.getByRole("link", { name: "Arrival queue", exact: true })).toBeVisible();
      await expect(primaryNavigation.getByText("My work", { exact: true })).toBeVisible();
      await expect(primaryNavigation.getByText("Hospital operations", { exact: true })).toBeVisible();
      await expect(primaryNavigation.getByText("Administration", { exact: true })).toBeVisible();
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Clinical care", { exact: true })
      })).toHaveCount(0);
    }

    if (profile.role === "FacilityManager" || profile.role === "FacilityViewer") {
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Hospital operations", { exact: true })
      })).toBeVisible();
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Patient journey", { exact: true })
      })).toHaveCount(0);
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Administration", { exact: true })
      })).toHaveCount(0);
    }

    if (profile.role === "PatientRegistrar") {
      const patientJourney = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Patient journey", { exact: true })
      });
      await expect(patientJourney).toBeVisible();
      await expect(patientJourney.getByRole("button", { name: "Patient journey" })).toHaveAttribute("aria-expanded", "true");
      await expect(primaryNavigation.getByText("Hospital operations", { exact: true })).toBeVisible();

      const hospitalOperations = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Hospital operations", { exact: true })
      });
      const hospitalOperationsToggle = hospitalOperations.getByRole("button", { name: "Hospital operations" });
      await expect(hospitalOperationsToggle).toHaveAttribute("aria-expanded", "false");
      await expect(hospitalOperations.getByRole("link", { name: "Billing and payments", exact: true })).toHaveCount(0);
      await hospitalOperationsToggle.focus();
      await page.keyboard.press("Enter");
      await expect(hospitalOperationsToggle).toHaveAttribute("aria-expanded", "true");
      await expect(hospitalOperations.getByRole("link", { name: "Billing and payments", exact: true })).toBeVisible();
      await page.keyboard.press("Space");
      await expect(hospitalOperationsToggle).toHaveAttribute("aria-expanded", "false");
      await expect(hospitalOperations.getByRole("link", { name: "Billing and payments", exact: true })).toHaveCount(0);
      await page.keyboard.press("Enter");
      await expect(hospitalOperationsToggle).toHaveAttribute("aria-expanded", "true");
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Clinical care", { exact: true })
      })).toHaveCount(0);
    }

    if (profile.role === "ClinicalUser") {
      const clinicalCare = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Clinical care", { exact: true })
      });
      await expect(clinicalCare).toBeVisible();
      await expect(clinicalCare.getByRole("button", { name: "Clinical care" })).toHaveAttribute("aria-expanded", "true");
      await expect(clinicalCare.getByRole("link", { name: "Clinical worklist", exact: true })).toBeVisible();
      await expect(primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Patient journey", { exact: true })
      })).toHaveCount(0);
    }

    if (profile.role === "FacilityViewer") {
      const viewerHospitalOperations = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Hospital operations", { exact: true })
      });
      const viewerHospitalOperationsToggle = viewerHospitalOperations.getByRole("button", { name: "Hospital operations" });
      if ((await viewerHospitalOperationsToggle.getAttribute("aria-expanded")) !== "true") {
        await viewerHospitalOperationsToggle.click();
      }
      await expect(viewerHospitalOperations.getByRole("link", { name: "Facility and beds", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Patient desk", exact: true })).toHaveCount(0);

      // A hidden navigation item is not enough: direct URLs must also be
      // normalized against the active membership's persisted permissions.
      await page.goto("/reception#reception");
      await expect(page).toHaveURL(/\/overview#overview$/);
      await expect(page.getByRole("heading", { name: "My work" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Patient desk", exact: true })).toHaveCount(0);
      const viewerHospitalOperationsAfterRedirect = primaryNavigation.locator(".nav-group").filter({
        has: page.getByText("Hospital operations", { exact: true })
      });
      const viewerHospitalOperationsAfterRedirectToggle = viewerHospitalOperationsAfterRedirect.getByRole("button", { name: "Hospital operations" });
      if ((await viewerHospitalOperationsAfterRedirectToggle.getAttribute("aria-expanded")) !== "true") {
        await viewerHospitalOperationsAfterRedirectToggle.click();
      }
      await expect(viewerHospitalOperationsAfterRedirect.getByRole("link", { name: "Facility and beds", exact: true })).toBeVisible();
    }

    const main = page.getByRole("main");
    await expect(main, profile.role + " must expose one main landmark").toHaveCount(1);
    await expect(main).toBeVisible();

    // The dedicated accessibility browser suite verifies keyboard entry
    // through the shared skip link. Keep this role matrix focused on each
    // persisted role's landmarks and named controls without depending on
    // leftover focus from the interactive navigation-group assertions.
    await expect(page.getByRole("link", { name: "Skip to main content" }))
      .toBeVisible();

    const unnamedControls = await page.locator("main button:visible, main a[href]:visible").evaluateAll(elements =>
      elements
        .filter(element =>
          !element.getAttribute("aria-label") &&
          !element.getAttribute("aria-labelledby") &&
          !element.getAttribute("title") &&
          !(element.textContent ?? "").trim()
        )
        .map(element => element.outerHTML.slice(0, 180))
    );
    expect(unnamedControls, profile.role + " controls must have accessible names").toEqual([]);

    const unlabeledFields = await page.locator("main input:visible, main select:visible, main textarea:visible").evaluateAll(elements =>
      elements
        .filter(element =>
          !((element as HTMLInputElement).labels?.length) &&
          !element.getAttribute("aria-label") &&
          !element.getAttribute("aria-labelledby")
        )
        .map(element => element.outerHTML.slice(0, 180))
    );
    expect(unlabeledFields, profile.role + " form fields must have associated labels").toEqual([]);
  }
});


test("clinical encounter start uses selected hospital timezone regardless of browser timezone", async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: "UTC", viewport: { width: 1280, height: 900 } });
  try {
    const page = await context.newPage();
    await installSession(page);
    const api = await installApi(page, true, "InProgress");
    api.setPermissions(clinicalPermissions);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Clinical worklist" })).toBeVisible();
    await page.getByRole("button", { name: "Refresh clinical queue" }).click();
    await expect(page.locator(".clinical-queue-row")).toContainText("02:35 pm");
    await page.getByRole("button", { name: /Open encounter for queue token \d+/ }).click();

    await expect(page.getByRole("heading", { name: "Consultation note" })).toBeVisible();
    await expect(page.getByText("Started 25 Nov 2026, 2:35 pm")).toBeVisible();
  } finally {
    await context.close();
  }
});
