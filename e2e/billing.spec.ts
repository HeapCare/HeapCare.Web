import { expect, test, type Page, type Route } from "@playwright/test";

const selectAllShortcut = process.platform === "darwin" ? "Meta+A" : "Control+A";

const tenantId = "10000000-0000-4000-8000-000000000001";
const hospitalId = "20000000-0000-4000-8000-000000000001";
const departmentId = "30000000-0000-4000-8000-000000000001";
const queueEntryId = "40000000-0000-4000-8000-000000000001";
const patientId = "50000000-0000-4000-8000-000000000001";
const serviceItemId = "60000000-0000-4000-8000-000000000001";
const invoiceId = "70000000-0000-4000-8000-000000000001";
const paymentId = "80000000-0000-4000-8000-000000000001";
const hospitalPath = "/api/v1/hospitals/" + hospitalId;
const visitInvoicePath = hospitalPath + "/billing/visits/" + queueEntryId + "/invoice";
const invoicePath = hospitalPath + "/billing/invoices";
const paymentsPath = invoicePath + "/" + invoiceId + "/payments";
const receiptPath = hospitalPath + "/billing/payments/" + paymentId + "/receipt";

const billingPermissions = [
  "billing.invoice.read",
  "billing.invoice.manage",
  "billing.payment.manage",
  "billing.catalogue.manage",
  "billing.report.read"
];

type FakePayment = {
  id: string;
  invoiceId: string;
  receiptNumber: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAtUtc: string;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": route.request().headers()["origin"] ?? "http://127.0.0.1:4174" },
    body: JSON.stringify(body)
  });
}

async function installAuthenticatedSession(page: Page) {
  await page.addInitScript(({ storageKey, storedUser }) => {
    sessionStorage.setItem(storageKey, JSON.stringify(storedUser));
    const printableWindow = window as Window & { __heapCarePrintCount?: number };
    printableWindow.__heapCarePrintCount = 0;
    window.print = () => {
      printableWindow.__heapCarePrintCount = (printableWindow.__heapCarePrintCount ?? 0) + 1;
    };
  }, {
    storageKey: "oidc.user:https://identity.test:compilecare-web",
    storedUser: {
      id_token: "isolated-e2e-id-token",
      access_token: "isolated-e2e-access-token",
      token_type: "Bearer",
      scope: "openid profile",
      profile: {
        sub: "e2e-billing-cashier",
        name: "E2E Billing Cashier"
      },
      expires_at: 4102444800
    }
  });
}

async function loadBillableVisits(page: Page, trigger: () => Promise<void>) {
  const queueResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === "GET" &&
      url.pathname === hospitalPath + "/queue" &&
      response.ok();
  });
  await trigger();
  const response = await queueResponse;
  expect(response.ok(), "Billable queue request should succeed before visit options are asserted").toBe(true);
}


async function expectInvoicePrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-invoice")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-invoice .billing-line")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-line > div")).toHaveCSS("overflow-wrap", "anywhere");
  await expect(page.locator("#billing .billing-invoice .billing-totals")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-payment-form")).toHaveCSS("display", "none");
  const paymentHistory = page.locator("#billing .billing-payment-history");
  if (await paymentHistory.count()) {
    await expect(paymentHistory).toHaveCSS("display", "none");
  }
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function expectReceiptPrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-receipt")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-receipt .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-invoice > :not(.billing-receipt)").first()).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function installApiMocks(page: Page, permissions: string[] = billingPermissions) {
  let invoice: Record<string, unknown> | null = null;
  const payments: FakePayment[] = [];
  const serviceItem = {
    id: serviceItemId,
    hospitalId,
    code: "OPD-CONSULT",
    name: "OPD Consultation",
    category: "Consultation",
    unitPrice: 500,
    isActive: true
  };
  const visit = {
    id: queueEntryId,
    hospitalId,
    departmentId,
    queueDateLocal: "2026-11-25",
    tokenNumber: 12,
    status: "Completed",
    checkedInAtUtc: "2026-11-25T09:00:00Z",
    calledAtUtc: "2026-11-25T09:02:00Z",
    startedAtUtc: "2026-11-25T09:05:00Z",
    completedAtUtc: "2026-11-25T09:20:00Z"
  };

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
          role: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions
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
        items: [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [serviceItem]);
    }

    if (method === "GET" && path === hospitalPath + "/queue") {
      return json(route, {
        items: [visit],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (path === visitInvoicePath && method === "GET") {
      if (!invoice) {
        return json(route, { title: "Visit invoice not found", detail: "Invoice not found", status: 404 }, 404);
      }
      return json(route, invoice);
    }

    if (path === invoicePath && method === "POST") {
      invoice = {
        id: invoiceId,
        hospitalId,
        queueEntryId,
        patientId,
        invoiceNumber: "INV-E2E-0001",
        issuedAtUtc: "2026-11-25T09:21:00Z",
        status: "Issued",
        subtotal: 500,
        amountPaid: 0,
        balanceDue: 500,
        lines: [{
          id: "90000000-0000-4000-8000-000000000001",
          serviceCode: "OPD-CONSULT",
          description: "OPD Consultation",
          quantity: 1,
          unitPrice: 500,
          lineTotal: 500
        }]
      };
      return json(route, invoice, 201);
    }

    if (path === paymentsPath && method === "GET") {
      return json(route, payments);
    }

    if (path === paymentsPath && method === "POST") {
      const body = request.postDataJSON() as { amount: number; method: string; reference: string | null };
      const payment: FakePayment = {
        id: paymentId,
        invoiceId,
        receiptNumber: "RCT-E2E-0001",
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        paidAtUtc: "2026-11-25T09:22:00Z"
      };
      payments.push(payment);
      invoice = {
        ...(invoice ?? {}),
        status: body.amount === 500 ? "Paid" : "PartiallyPaid",
        amountPaid: body.amount,
        balanceDue: Math.max(0, 500 - body.amount)
      };
      return json(route, payment, 201);
    }

    if (path === receiptPath && method === "GET") {
      const payment = payments.find(item => item.id === paymentId);
      if (!payment) return json(route, { title: "Receipt not found", status: 404 }, 404);
      return json(route, {
        receiptNumber: payment.receiptNumber,
        invoiceNumber: "INV-E2E-0001",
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
}

test("cashier issues an invoice, records payment, reloads and reprints the receipt", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();

  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await expect(page.getByText("OPD Consultation")).toBeVisible();

  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.getByText("Operational invoice · Not a statutory tax invoice")).toBeVisible();
  await expect(page.locator(".billing-invoice").getByText(patientId, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectInvoicePrintIsolation(page);

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("UPI");
  await page.getByLabel("Reference (optional)").fill("E2E-UPI-001");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");

  await page.reload();
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");
  await expect(page.getByRole("heading", { name: "Payment history" })).toBeVisible();
  await expect(page.getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue invoice" })).toHaveCount(0);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText("PAYMENT RECEIPT", { exact: true })).toBeVisible();
  await expect(page.getByText("Reconciliation reference: E2E-UPI-001")).toBeVisible();
  await page.getByRole("button", { name: "Print receipt" }).click();
  // The preceding page.reload() creates a new document and reinitializes the test-only counter.
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

test("receipt omits an empty optional reconciliation reference", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("Cash");
  await expect(page.getByLabel("Reference (optional)")).toHaveValue("");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText(/Reconciliation reference:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

test("switching visits prints only the current invoice and receipt and paginates long invoices", async ({ page }) => {
  await installAuthenticatedSession(page);

  const secondQueueEntryId = "40000000-0000-4000-8000-000000000002";
  const firstInvoiceId = "70000000-0000-4000-8000-000000000001";
  const secondInvoiceId = "70000000-0000-4000-8000-000000000002";
  const firstPaymentId = "80000000-0000-4000-8000-000000000001";
  const secondPaymentId = "80000000-0000-4000-8000-000000000002";
  const firstInvoiceNumber = "INV-PRINT-VISIT-A";
  const secondInvoiceNumber = "INV-PRINT-VISIT-B";
  const firstReceiptNumber = "RCT-PRINT-VISIT-A";
  const secondReceiptNumber = "RCT-PRINT-VISIT-B";
  const firstVisit = {
    id: queueEntryId,
    hospitalId,
    departmentId,
    queueDateLocal: "2026-11-30",
    tokenNumber: 17,
    status: "Completed",
    checkedInAtUtc: "2026-11-30T09:00:00Z",
    calledAtUtc: "2026-11-30T09:02:00Z",
    startedAtUtc: "2026-11-30T09:05:00Z",
    completedAtUtc: "2026-11-30T09:20:00Z"
  };
  const secondVisit = { ...firstVisit, id: secondQueueEntryId, tokenNumber: 18 };
  const firstInvoice = {
    id: firstInvoiceId,
    hospitalId,
    queueEntryId,
    patientId,
    invoiceNumber: firstInvoiceNumber,
    issuedAtUtc: "2026-11-30T09:21:00Z",
    status: "Paid",
    subtotal: 100,
    amountPaid: 100,
    balanceDue: 0,
    lines: [{
      id: "90000000-0000-4000-8000-000000000001",
      serviceCode: "FIRST-VISIT",
      description: "FIRST VISIT DETAIL ONLY",
      quantity: 1,
      unitPrice: 100,
      lineTotal: 100
    }]
  };
  const longInvoiceLines = Array.from({ length: 55 }, (_, index) => ({
    id: `90000000-0000-4000-8000-${String(index + 2).padStart(12, "0")}`,
    serviceCode: `SECOND-${String(index + 1).padStart(2, "0")}`,
    description: `SECOND VISIT ONLY · Long operational service description ${index + 1} with a deliberately extended reference string for print wrapping and pagination acceptance`,
    quantity: 1,
    unitPrice: 100,
    lineTotal: 100
  }));
  const secondInvoice = {
    id: secondInvoiceId,
    hospitalId,
    queueEntryId: secondQueueEntryId,
    patientId,
    invoiceNumber: secondInvoiceNumber,
    issuedAtUtc: "2026-11-30T10:21:00Z",
    status: "Paid",
    subtotal: 5500,
    amountPaid: 5500,
    balanceDue: 0,
    lines: longInvoiceLines
  };
  const firstPayment = {
    id: firstPaymentId,
    invoiceId: firstInvoiceId,
    receiptNumber: firstReceiptNumber,
    amount: 100,
    method: "Cash",
    reference: "VISIT-A-ONLY-REFERENCE",
    paidAtUtc: "2026-11-30T09:22:00Z"
  };
  const secondPayment = {
    id: secondPaymentId,
    invoiceId: secondInvoiceId,
    receiptNumber: secondReceiptNumber,
    amount: 5500,
    method: "UPI",
    reference: "VISIT-B-ONLY-REFERENCE",
    paidAtUtc: "2026-11-30T10:22:00Z"
  };
  const invoiceByVisit: Record<string, typeof firstInvoice | typeof secondInvoice> = {
    [queueEntryId]: firstInvoice,
    [secondQueueEntryId]: secondInvoice
  };
  const paymentsByInvoice: Record<string, typeof firstPayment[]> = {
    [firstInvoiceId]: [firstPayment],
    [secondInvoiceId]: [secondPayment]
  };
  const receiptsByPayment = {
    [firstPaymentId]: {
      receiptNumber: firstReceiptNumber,
      invoiceNumber: firstInvoiceNumber,
      hospitalId,
      patientId,
      amount: 100,
      method: "Cash",
      reference: "VISIT-A-ONLY-REFERENCE",
      paidAtUtc: firstPayment.paidAtUtc
    },
    [secondPaymentId]: {
      receiptNumber: secondReceiptNumber,
      invoiceNumber: secondInvoiceNumber,
      hospitalId,
      patientId,
      amount: 5500,
      method: "UPI",
      reference: "VISIT-B-ONLY-REFERENCE",
      paidAtUtc: secondPayment.paidAtUtc
    }
  };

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
          tenantName: "HeapCare Print Test Group",
          tenantSlug: "heapcare-print-test",
          role: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions: billingPermissions
        }],
        page: 1, pageSize: 100, totalCount: 1, totalPages: 1
      });
    }
    if (method === "GET" && path === "/api/v1/hospitals") {
      return json(route, {
        items: [{ id: hospitalId, name: "HeapCare Print Test Hospital", code: "PRINT01" }],
        page: 1, pageSize: 100, totalCount: 1, totalPages: 1
      });
    }
    if (method === "GET" && path === hospitalPath + "/departments") {
      return json(route, {
        items: [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }],
        page: 1, pageSize: 100, totalCount: 1, totalPages: 1
      });
    }
    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [{
        id: serviceItemId, hospitalId, code: "OPD-CONSULT",
        name: "OPD Consultation", category: "Consultation", unitPrice: 100, isActive: true
      }]);
    }
    if (method === "GET" && path === hospitalPath + "/queue") {
      return json(route, {
        items: [firstVisit, secondVisit],
        page: 1, pageSize: 50, totalCount: 2, totalPages: 1
      });
    }

    const visitInvoiceMatch = path.match(new RegExp(`^${hospitalPath}/billing/visits/([^/]+)/invoiceimport { expect, test, type Page, type Route } from "@playwright/test";

const selectAllShortcut = process.platform === "darwin" ? "Meta+A" : "Control+A";

const tenantId = "10000000-0000-4000-8000-000000000001";
const hospitalId = "20000000-0000-4000-8000-000000000001";
const departmentId = "30000000-0000-4000-8000-000000000001";
const queueEntryId = "40000000-0000-4000-8000-000000000001";
const patientId = "50000000-0000-4000-8000-000000000001";
const serviceItemId = "60000000-0000-4000-8000-000000000001";
const invoiceId = "70000000-0000-4000-8000-000000000001";
const paymentId = "80000000-0000-4000-8000-000000000001";
const hospitalPath = "/api/v1/hospitals/" + hospitalId;
const visitInvoicePath = hospitalPath + "/billing/visits/" + queueEntryId + "/invoice";
const invoicePath = hospitalPath + "/billing/invoices";
const paymentsPath = invoicePath + "/" + invoiceId + "/payments";
const receiptPath = hospitalPath + "/billing/payments/" + paymentId + "/receipt";

const billingPermissions = [
  "billing.invoice.read",
  "billing.invoice.manage",
  "billing.payment.manage",
  "billing.catalogue.manage",
  "billing.report.read"
];

type FakePayment = {
  id: string;
  invoiceId: string;
  receiptNumber: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAtUtc: string;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": route.request().headers()["origin"] ?? "http://127.0.0.1:4174" },
    body: JSON.stringify(body)
  });
}

async function installAuthenticatedSession(page: Page) {
  await page.addInitScript(({ storageKey, storedUser }) => {
    sessionStorage.setItem(storageKey, JSON.stringify(storedUser));
    const printableWindow = window as Window & { __heapCarePrintCount?: number };
    printableWindow.__heapCarePrintCount = 0;
    window.print = () => {
      printableWindow.__heapCarePrintCount = (printableWindow.__heapCarePrintCount ?? 0) + 1;
    };
  }, {
    storageKey: "oidc.user:https://identity.test:compilecare-web",
    storedUser: {
      id_token: "isolated-e2e-id-token",
      access_token: "isolated-e2e-access-token",
      token_type: "Bearer",
      scope: "openid profile",
      profile: {
        sub: "e2e-billing-cashier",
        name: "E2E Billing Cashier"
      },
      expires_at: 4102444800
    }
  });
}

async function loadBillableVisits(page: Page, trigger: () => Promise<void>) {
  const queueResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === "GET" &&
      url.pathname === hospitalPath + "/queue" &&
      response.ok();
  });
  await trigger();
  const response = await queueResponse;
  expect(response.ok(), "Billable queue request should succeed before visit options are asserted").toBe(true);
}


async function expectInvoicePrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-invoice")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-invoice .billing-line")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-line > div")).toHaveCSS("overflow-wrap", "anywhere");
  await expect(page.locator("#billing .billing-invoice .billing-totals")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-payment-form")).toHaveCSS("display", "none");
  const paymentHistory = page.locator("#billing .billing-payment-history");
  if (await paymentHistory.count()) {
    await expect(paymentHistory).toHaveCSS("display", "none");
  }
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function expectReceiptPrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-receipt")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-receipt .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-invoice > :not(.billing-receipt)").first()).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function installApiMocks(page: Page, permissions: string[] = billingPermissions) {
  let invoice: Record<string, unknown> | null = null;
  const payments: FakePayment[] = [];
  const serviceItem = {
    id: serviceItemId,
    hospitalId,
    code: "OPD-CONSULT",
    name: "OPD Consultation",
    category: "Consultation",
    unitPrice: 500,
    isActive: true
  };
  const visit = {
    id: queueEntryId,
    hospitalId,
    departmentId,
    queueDateLocal: "2026-11-25",
    tokenNumber: 12,
    status: "Completed",
    checkedInAtUtc: "2026-11-25T09:00:00Z",
    calledAtUtc: "2026-11-25T09:02:00Z",
    startedAtUtc: "2026-11-25T09:05:00Z",
    completedAtUtc: "2026-11-25T09:20:00Z"
  };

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
          role: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions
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
        items: [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [serviceItem]);
    }

    if (method === "GET" && path === hospitalPath + "/queue") {
      return json(route, {
        items: [visit],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (path === visitInvoicePath && method === "GET") {
      if (!invoice) {
        return json(route, { title: "Visit invoice not found", detail: "Invoice not found", status: 404 }, 404);
      }
      return json(route, invoice);
    }

    if (path === invoicePath && method === "POST") {
      invoice = {
        id: invoiceId,
        hospitalId,
        queueEntryId,
        patientId,
        invoiceNumber: "INV-E2E-0001",
        issuedAtUtc: "2026-11-25T09:21:00Z",
        status: "Issued",
        subtotal: 500,
        amountPaid: 0,
        balanceDue: 500,
        lines: [{
          id: "90000000-0000-4000-8000-000000000001",
          serviceCode: "OPD-CONSULT",
          description: "OPD Consultation",
          quantity: 1,
          unitPrice: 500,
          lineTotal: 500
        }]
      };
      return json(route, invoice, 201);
    }

    if (path === paymentsPath && method === "GET") {
      return json(route, payments);
    }

    if (path === paymentsPath && method === "POST") {
      const body = request.postDataJSON() as { amount: number; method: string; reference: string | null };
      const payment: FakePayment = {
        id: paymentId,
        invoiceId,
        receiptNumber: "RCT-E2E-0001",
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        paidAtUtc: "2026-11-25T09:22:00Z"
      };
      payments.push(payment);
      invoice = {
        ...(invoice ?? {}),
        status: body.amount === 500 ? "Paid" : "PartiallyPaid",
        amountPaid: body.amount,
        balanceDue: Math.max(0, 500 - body.amount)
      };
      return json(route, payment, 201);
    }

    if (path === receiptPath && method === "GET") {
      const payment = payments.find(item => item.id === paymentId);
      if (!payment) return json(route, { title: "Receipt not found", status: 404 }, 404);
      return json(route, {
        receiptNumber: payment.receiptNumber,
        invoiceNumber: "INV-E2E-0001",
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
}

test("cashier issues an invoice, records payment, reloads and reprints the receipt", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();

  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await expect(page.getByText("OPD Consultation")).toBeVisible();

  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.getByText("Operational invoice · Not a statutory tax invoice")).toBeVisible();
  await expect(page.locator(".billing-invoice").getByText(patientId, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectInvoicePrintIsolation(page);

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("UPI");
  await page.getByLabel("Reference (optional)").fill("E2E-UPI-001");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");

  await page.reload();
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");
  await expect(page.getByRole("heading", { name: "Payment history" })).toBeVisible();
  await expect(page.getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue invoice" })).toHaveCount(0);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText("PAYMENT RECEIPT", { exact: true })).toBeVisible();
  await expect(page.getByText("Reconciliation reference: E2E-UPI-001")).toBeVisible();
  await page.getByRole("button", { name: "Print receipt" }).click();
  // The preceding page.reload() creates a new document and reinitializes the test-only counter.
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

test("receipt omits an empty optional reconciliation reference", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("Cash");
  await expect(page.getByLabel("Reference (optional)")).toHaveValue("");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText(/Reconciliation reference:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

));
    if (method === "GET" && visitInvoiceMatch) {
      const invoice = invoiceByVisit[visitInvoiceMatch[1]];
      return invoice
        ? json(route, invoice)
        : json(route, { title: "Invoice not found", status: 404 }, 404);
    }

    const paymentHistoryMatch = path.match(new RegExp(`^${invoicePath}/([^/]+)/paymentsimport { expect, test, type Page, type Route } from "@playwright/test";

const selectAllShortcut = process.platform === "darwin" ? "Meta+A" : "Control+A";

const tenantId = "10000000-0000-4000-8000-000000000001";
const hospitalId = "20000000-0000-4000-8000-000000000001";
const departmentId = "30000000-0000-4000-8000-000000000001";
const queueEntryId = "40000000-0000-4000-8000-000000000001";
const patientId = "50000000-0000-4000-8000-000000000001";
const serviceItemId = "60000000-0000-4000-8000-000000000001";
const invoiceId = "70000000-0000-4000-8000-000000000001";
const paymentId = "80000000-0000-4000-8000-000000000001";
const hospitalPath = "/api/v1/hospitals/" + hospitalId;
const visitInvoicePath = hospitalPath + "/billing/visits/" + queueEntryId + "/invoice";
const invoicePath = hospitalPath + "/billing/invoices";
const paymentsPath = invoicePath + "/" + invoiceId + "/payments";
const receiptPath = hospitalPath + "/billing/payments/" + paymentId + "/receipt";

const billingPermissions = [
  "billing.invoice.read",
  "billing.invoice.manage",
  "billing.payment.manage",
  "billing.catalogue.manage",
  "billing.report.read"
];

type FakePayment = {
  id: string;
  invoiceId: string;
  receiptNumber: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAtUtc: string;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": route.request().headers()["origin"] ?? "http://127.0.0.1:4174" },
    body: JSON.stringify(body)
  });
}

async function installAuthenticatedSession(page: Page) {
  await page.addInitScript(({ storageKey, storedUser }) => {
    sessionStorage.setItem(storageKey, JSON.stringify(storedUser));
    const printableWindow = window as Window & { __heapCarePrintCount?: number };
    printableWindow.__heapCarePrintCount = 0;
    window.print = () => {
      printableWindow.__heapCarePrintCount = (printableWindow.__heapCarePrintCount ?? 0) + 1;
    };
  }, {
    storageKey: "oidc.user:https://identity.test:compilecare-web",
    storedUser: {
      id_token: "isolated-e2e-id-token",
      access_token: "isolated-e2e-access-token",
      token_type: "Bearer",
      scope: "openid profile",
      profile: {
        sub: "e2e-billing-cashier",
        name: "E2E Billing Cashier"
      },
      expires_at: 4102444800
    }
  });
}

async function loadBillableVisits(page: Page, trigger: () => Promise<void>) {
  const queueResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === "GET" &&
      url.pathname === hospitalPath + "/queue" &&
      response.ok();
  });
  await trigger();
  const response = await queueResponse;
  expect(response.ok(), "Billable queue request should succeed before visit options are asserted").toBe(true);
}


async function expectInvoicePrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-invoice")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-invoice .billing-line")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-line > div")).toHaveCSS("overflow-wrap", "anywhere");
  await expect(page.locator("#billing .billing-invoice .billing-totals")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-payment-form")).toHaveCSS("display", "none");
  const paymentHistory = page.locator("#billing .billing-payment-history");
  if (await paymentHistory.count()) {
    await expect(paymentHistory).toHaveCSS("display", "none");
  }
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function expectReceiptPrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-receipt")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-receipt .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-invoice > :not(.billing-receipt)").first()).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function installApiMocks(page: Page, permissions: string[] = billingPermissions) {
  let invoice: Record<string, unknown> | null = null;
  const payments: FakePayment[] = [];
  const serviceItem = {
    id: serviceItemId,
    hospitalId,
    code: "OPD-CONSULT",
    name: "OPD Consultation",
    category: "Consultation",
    unitPrice: 500,
    isActive: true
  };
  const visit = {
    id: queueEntryId,
    hospitalId,
    departmentId,
    queueDateLocal: "2026-11-25",
    tokenNumber: 12,
    status: "Completed",
    checkedInAtUtc: "2026-11-25T09:00:00Z",
    calledAtUtc: "2026-11-25T09:02:00Z",
    startedAtUtc: "2026-11-25T09:05:00Z",
    completedAtUtc: "2026-11-25T09:20:00Z"
  };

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
          role: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions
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
        items: [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [serviceItem]);
    }

    if (method === "GET" && path === hospitalPath + "/queue") {
      return json(route, {
        items: [visit],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (path === visitInvoicePath && method === "GET") {
      if (!invoice) {
        return json(route, { title: "Visit invoice not found", detail: "Invoice not found", status: 404 }, 404);
      }
      return json(route, invoice);
    }

    if (path === invoicePath && method === "POST") {
      invoice = {
        id: invoiceId,
        hospitalId,
        queueEntryId,
        patientId,
        invoiceNumber: "INV-E2E-0001",
        issuedAtUtc: "2026-11-25T09:21:00Z",
        status: "Issued",
        subtotal: 500,
        amountPaid: 0,
        balanceDue: 500,
        lines: [{
          id: "90000000-0000-4000-8000-000000000001",
          serviceCode: "OPD-CONSULT",
          description: "OPD Consultation",
          quantity: 1,
          unitPrice: 500,
          lineTotal: 500
        }]
      };
      return json(route, invoice, 201);
    }

    if (path === paymentsPath && method === "GET") {
      return json(route, payments);
    }

    if (path === paymentsPath && method === "POST") {
      const body = request.postDataJSON() as { amount: number; method: string; reference: string | null };
      const payment: FakePayment = {
        id: paymentId,
        invoiceId,
        receiptNumber: "RCT-E2E-0001",
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        paidAtUtc: "2026-11-25T09:22:00Z"
      };
      payments.push(payment);
      invoice = {
        ...(invoice ?? {}),
        status: body.amount === 500 ? "Paid" : "PartiallyPaid",
        amountPaid: body.amount,
        balanceDue: Math.max(0, 500 - body.amount)
      };
      return json(route, payment, 201);
    }

    if (path === receiptPath && method === "GET") {
      const payment = payments.find(item => item.id === paymentId);
      if (!payment) return json(route, { title: "Receipt not found", status: 404 }, 404);
      return json(route, {
        receiptNumber: payment.receiptNumber,
        invoiceNumber: "INV-E2E-0001",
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
}

test("cashier issues an invoice, records payment, reloads and reprints the receipt", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();

  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await expect(page.getByText("OPD Consultation")).toBeVisible();

  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.getByText("Operational invoice · Not a statutory tax invoice")).toBeVisible();
  await expect(page.locator(".billing-invoice").getByText(patientId, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectInvoicePrintIsolation(page);

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("UPI");
  await page.getByLabel("Reference (optional)").fill("E2E-UPI-001");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");

  await page.reload();
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");
  await expect(page.getByRole("heading", { name: "Payment history" })).toBeVisible();
  await expect(page.getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue invoice" })).toHaveCount(0);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText("PAYMENT RECEIPT", { exact: true })).toBeVisible();
  await expect(page.getByText("Reconciliation reference: E2E-UPI-001")).toBeVisible();
  await page.getByRole("button", { name: "Print receipt" }).click();
  // The preceding page.reload() creates a new document and reinitializes the test-only counter.
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

test("receipt omits an empty optional reconciliation reference", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("Cash");
  await expect(page.getByLabel("Reference (optional)")).toHaveValue("");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText(/Reconciliation reference:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

));
    if (method === "GET" && paymentHistoryMatch) {
      return json(route, paymentsByInvoice[paymentHistoryMatch[1]] ?? []);
    }

    const receiptMatch = path.match(new RegExp(`^${hospitalPath}/billing/payments/([^/]+)/receiptimport { expect, test, type Page, type Route } from "@playwright/test";

const selectAllShortcut = process.platform === "darwin" ? "Meta+A" : "Control+A";

const tenantId = "10000000-0000-4000-8000-000000000001";
const hospitalId = "20000000-0000-4000-8000-000000000001";
const departmentId = "30000000-0000-4000-8000-000000000001";
const queueEntryId = "40000000-0000-4000-8000-000000000001";
const patientId = "50000000-0000-4000-8000-000000000001";
const serviceItemId = "60000000-0000-4000-8000-000000000001";
const invoiceId = "70000000-0000-4000-8000-000000000001";
const paymentId = "80000000-0000-4000-8000-000000000001";
const hospitalPath = "/api/v1/hospitals/" + hospitalId;
const visitInvoicePath = hospitalPath + "/billing/visits/" + queueEntryId + "/invoice";
const invoicePath = hospitalPath + "/billing/invoices";
const paymentsPath = invoicePath + "/" + invoiceId + "/payments";
const receiptPath = hospitalPath + "/billing/payments/" + paymentId + "/receipt";

const billingPermissions = [
  "billing.invoice.read",
  "billing.invoice.manage",
  "billing.payment.manage",
  "billing.catalogue.manage",
  "billing.report.read"
];

type FakePayment = {
  id: string;
  invoiceId: string;
  receiptNumber: string;
  amount: number;
  method: string;
  reference: string | null;
  paidAtUtc: string;
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    headers: { "access-control-allow-origin": route.request().headers()["origin"] ?? "http://127.0.0.1:4174" },
    body: JSON.stringify(body)
  });
}

async function installAuthenticatedSession(page: Page) {
  await page.addInitScript(({ storageKey, storedUser }) => {
    sessionStorage.setItem(storageKey, JSON.stringify(storedUser));
    const printableWindow = window as Window & { __heapCarePrintCount?: number };
    printableWindow.__heapCarePrintCount = 0;
    window.print = () => {
      printableWindow.__heapCarePrintCount = (printableWindow.__heapCarePrintCount ?? 0) + 1;
    };
  }, {
    storageKey: "oidc.user:https://identity.test:compilecare-web",
    storedUser: {
      id_token: "isolated-e2e-id-token",
      access_token: "isolated-e2e-access-token",
      token_type: "Bearer",
      scope: "openid profile",
      profile: {
        sub: "e2e-billing-cashier",
        name: "E2E Billing Cashier"
      },
      expires_at: 4102444800
    }
  });
}

async function loadBillableVisits(page: Page, trigger: () => Promise<void>) {
  const queueResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return response.request().method() === "GET" &&
      url.pathname === hospitalPath + "/queue" &&
      response.ok();
  });
  await trigger();
  const response = await queueResponse;
  expect(response.ok(), "Billable queue request should succeed before visit options are asserted").toBe(true);
}


async function expectInvoicePrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-invoice")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-invoice .billing-line")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-line > div")).toHaveCSS("overflow-wrap", "anywhere");
  await expect(page.locator("#billing .billing-invoice .billing-totals")).toHaveCSS("break-inside", "avoid");
  await expect(page.locator("#billing .billing-invoice .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-payment-form")).toHaveCSS("display", "none");
  const paymentHistory = page.locator("#billing .billing-payment-history");
  if (await paymentHistory.count()) {
    await expect(paymentHistory).toHaveCSS("display", "none");
  }
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function expectReceiptPrintIsolation(page: Page) {
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("#billing .billing-receipt")).toHaveCSS("visibility", "visible");
  await expect(page.locator("#billing .billing-receipt .billing-document-actions")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-grid")).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-invoice > :not(.billing-receipt)").first()).toHaveCSS("display", "none");
  await expect(page.locator("#billing .billing-report")).toHaveCSS("display", "none");
  await page.emulateMedia({ media: null });
}

async function installApiMocks(page: Page, permissions: string[] = billingPermissions) {
  let invoice: Record<string, unknown> | null = null;
  const payments: FakePayment[] = [];
  const serviceItem = {
    id: serviceItemId,
    hospitalId,
    code: "OPD-CONSULT",
    name: "OPD Consultation",
    category: "Consultation",
    unitPrice: 500,
    isActive: true
  };
  const visit = {
    id: queueEntryId,
    hospitalId,
    departmentId,
    queueDateLocal: "2026-11-25",
    tokenNumber: 12,
    status: "Completed",
    checkedInAtUtc: "2026-11-25T09:00:00Z",
    calledAtUtc: "2026-11-25T09:02:00Z",
    startedAtUtc: "2026-11-25T09:05:00Z",
    completedAtUtc: "2026-11-25T09:20:00Z"
  };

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
          role: "HospitalAdmin",
          scopes: [{ scopeType: "Hospital", hospitalId, departmentId: null }],
          permissions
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
        items: [{ id: departmentId, hospitalId, name: "Medicine", code: "MED" }],
        page: 1,
        pageSize: 100,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (method === "GET" && path === hospitalPath + "/billing/service-items") {
      return json(route, [serviceItem]);
    }

    if (method === "GET" && path === hospitalPath + "/queue") {
      return json(route, {
        items: [visit],
        page: 1,
        pageSize: 50,
        totalCount: 1,
        totalPages: 1
      });
    }

    if (path === visitInvoicePath && method === "GET") {
      if (!invoice) {
        return json(route, { title: "Visit invoice not found", detail: "Invoice not found", status: 404 }, 404);
      }
      return json(route, invoice);
    }

    if (path === invoicePath && method === "POST") {
      invoice = {
        id: invoiceId,
        hospitalId,
        queueEntryId,
        patientId,
        invoiceNumber: "INV-E2E-0001",
        issuedAtUtc: "2026-11-25T09:21:00Z",
        status: "Issued",
        subtotal: 500,
        amountPaid: 0,
        balanceDue: 500,
        lines: [{
          id: "90000000-0000-4000-8000-000000000001",
          serviceCode: "OPD-CONSULT",
          description: "OPD Consultation",
          quantity: 1,
          unitPrice: 500,
          lineTotal: 500
        }]
      };
      return json(route, invoice, 201);
    }

    if (path === paymentsPath && method === "GET") {
      return json(route, payments);
    }

    if (path === paymentsPath && method === "POST") {
      const body = request.postDataJSON() as { amount: number; method: string; reference: string | null };
      const payment: FakePayment = {
        id: paymentId,
        invoiceId,
        receiptNumber: "RCT-E2E-0001",
        amount: body.amount,
        method: body.method,
        reference: body.reference,
        paidAtUtc: "2026-11-25T09:22:00Z"
      };
      payments.push(payment);
      invoice = {
        ...(invoice ?? {}),
        status: body.amount === 500 ? "Paid" : "PartiallyPaid",
        amountPaid: body.amount,
        balanceDue: Math.max(0, 500 - body.amount)
      };
      return json(route, payment, 201);
    }

    if (path === receiptPath && method === "GET") {
      const payment = payments.find(item => item.id === paymentId);
      if (!payment) return json(route, { title: "Receipt not found", status: 404 }, 404);
      return json(route, {
        receiptNumber: payment.receiptNumber,
        invoiceNumber: "INV-E2E-0001",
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
}

test("cashier issues an invoice, records payment, reloads and reprints the receipt", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();

  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await expect(page.getByText("OPD Consultation")).toBeVisible();

  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.getByText("Operational invoice · Not a statutory tax invoice")).toBeVisible();
  await expect(page.locator(".billing-invoice").getByText(patientId, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectInvoicePrintIsolation(page);

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("UPI");
  await page.getByLabel("Reference (optional)").fill("E2E-UPI-001");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");

  await page.reload();
  await expect(page.getByRole("link", { name: "Billing" })).toBeVisible();
  await page.getByRole("link", { name: "Billing" }).click();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);

  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
  await expect(page.locator(".invoice-status")).toHaveText("Paid");
  await expect(page.getByRole("heading", { name: "Payment history" })).toBeVisible();
  await expect(page.getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.getByRole("button", { name: "Issue invoice" })).toHaveCount(0);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText("PAYMENT RECEIPT", { exact: true })).toBeVisible();
  await expect(page.getByText("Reconciliation reference: E2E-UPI-001")).toBeVisible();
  await page.getByRole("button", { name: "Print receipt" }).click();
  // The preceding page.reload() creates a new document and reinitializes the test-only counter.
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

test("receipt omits an empty optional reconciliation reference", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());
  await page.getByLabel("In-progress or completed visit").selectOption(queueEntryId);
  await page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" }).fill("1");
  await page.getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();

  await page.getByLabel("Amount (INR)").fill("500");
  await page.getByLabel("Method").selectOption("Cash");
  await expect(page.getByLabel("Reference (optional)")).toHaveValue("");
  await page.getByRole("button", { name: "Record payment" }).click();

  await expect(page.locator(".billing-receipt").getByText("RCT-E2E-0001")).toBeVisible();
  await expect(page.locator(".billing-receipt").getByText(/Reconciliation reference:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
});

));
    if (method === "GET" && receiptMatch) {
      const receipt = receiptsByPayment[receiptMatch[1] as keyof typeof receiptsByPayment];
      return receipt
        ? json(route, receipt)
        : json(route, { title: "Receipt not found", status: 404 }, 404);
    }

    return json(route, {
      title: "Unexpected test API request",
      detail: method + " " + path + " is not mocked by this cross-visit print test",
      status: 501
    }, 501);
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Billing" }).click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();
  await loadBillableVisits(page, () => page.getByRole("button", { name: "Load billable visits" }).click());

  const visitSelect = page.getByLabel("In-progress or completed visit");
  await visitSelect.selectOption(queueEntryId);
  await expect(page.getByRole("heading", { name: firstInvoiceNumber })).toBeVisible();
  await expect(page.getByText("FIRST VISIT DETAIL ONLY")).toBeVisible();
  await expect(page.getByText("SECOND VISIT ONLY")).toHaveCount(0);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText(firstReceiptNumber)).toBeVisible();
  await expect(page.getByText("Reconciliation reference: VISIT-A-ONLY-REFERENCE")).toBeVisible();
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(1);
  await expectReceiptPrintIsolation(page);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  await visitSelect.selectOption(secondQueueEntryId);
  await expect(page.getByRole("heading", { name: secondInvoiceNumber })).toBeVisible();
  await expect(page.getByText("SECOND VISIT ONLY").first()).toBeVisible();
  await expect(page.getByText("FIRST VISIT DETAIL ONLY")).toHaveCount(0);
  await expect(page.locator(".billing-receipt")).toHaveCount(0);
  await expect(page.getByText(firstReceiptNumber)).toHaveCount(0);

  await page.getByRole("button", { name: "Print invoice" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(2);
  await expectInvoicePrintIsolation(page);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));

  const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
  const pdfSource = pdf.toString("latin1");
  const printedPageCount = (pdfSource.match(/\/Type\s*\/Page\b/g) ?? []).length;
  expect(printedPageCount, "The long selected invoice should produce multiple A4 print pages").toBeGreaterThan(1);

  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByText(secondReceiptNumber)).toBeVisible();
  await expect(page.getByText("Reconciliation reference: VISIT-B-ONLY-REFERENCE")).toBeVisible();
  await expect(page.getByText(firstReceiptNumber)).toHaveCount(0);
  await page.getByRole("button", { name: "Print receipt" }).click();
  await expect.poll(() => page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  )).toBe(3);
  await expectReceiptPrintIsolation(page);
});

test("a membership without billing permissions does not expose the billing workspace", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page, ["queue.read"]);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Hospital workspace" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Billing" })).toHaveCount(0);
  await expect(page.locator("#billing")).toHaveCount(0);
});

test("cashier can select a billable visit and issue an invoice using keyboard navigation", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  const billingLink = page.getByRole("link", { name: "Billing" });
  await expect(billingLink).toBeVisible();
  await billingLink.click();
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();

  const loadVisits = page.getByRole("button", { name: "Load billable visits" });
  await loadBillableVisits(page, () => loadVisits.click());
  const visitSelect = page.getByLabel("In-progress or completed visit");
  await expect(visitSelect.locator("option")).toHaveCount(2);
  await loadVisits.focus();
  await page.keyboard.press("Tab");
  await expect(visitSelect).toBeFocused();

  const selectFocus = await visitSelect.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(selectFocus.style).toBe("solid");
  expect(selectFocus.width).toBe("3px");

  // Native select popup keys differ across macOS and Linux Chromium; preserve focus-order assertions
  // and use Playwright selection to trigger the same application change event consistently.
  await visitSelect.selectOption(queueEntryId);
  const quantity = page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" });
  await expect(quantity).toBeEnabled();
  await expect(visitSelect).toBeEnabled();
  await visitSelect.focus();
  await page.keyboard.press("Tab");
  const billingFocusTarget = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return active ? {
      tagName: active.tagName,
      id: active.id,
      ariaLabel: active.getAttribute("aria-label"),
      text: active.textContent?.trim().slice(0, 80)
    } : null;
  });
  expect(
    await quantity.evaluate(element => element === document.activeElement),
    `Tab focus target after billing visit selection: ${JSON.stringify(billingFocusTarget)}`
  ).toBe(true);

  await page.keyboard.press(selectAllShortcut);
  await page.keyboard.type("1");
  const issueInvoice = page.getByRole("button", { name: "Issue invoice" });
  await page.keyboard.press("Tab");
  await expect(issueInvoice).toBeFocused();

  const buttonFocus = await issueInvoice.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(buttonFocus.style).toBe("solid");
  expect(buttonFocus.width).toBe("3px");

  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();
});

test("cashier can record a payment and print its receipt using keyboard controls", async ({ page }) => {
  await installAuthenticatedSession(page);
  await installApiMocks(page);

  await page.goto("/");
  const billingLink = page.getByRole("link", { name: "Billing" });
  await expect(billingLink).toBeVisible();
  await billingLink.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "OPD billing and settlement" })).toBeVisible();

  const loadVisits = page.getByRole("button", { name: "Load billable visits" });
  await loadVisits.focus();
  await loadBillableVisits(page, () => page.keyboard.press("Enter"));
  const visitSelect = page.getByLabel("In-progress or completed visit");
  await expect(visitSelect.locator("option")).toHaveCount(2);
  await visitSelect.focus();
  // Native select popup keys differ across macOS and Linux Chromium; preserve focus-order assertions
  // and use Playwright selection to trigger the same application change event consistently.
  await visitSelect.selectOption(queueEntryId);

  const quantity = page.getByRole("spinbutton", { name: "Quantity for OPD Consultation" });
  await expect(quantity).toBeEnabled();
  await visitSelect.focus();
  await page.keyboard.press("Tab");
  await expect(quantity).toBeFocused();
  await page.keyboard.press(selectAllShortcut);
  await page.keyboard.type("1");

  const issueInvoice = page.getByRole("button", { name: "Issue invoice" });
  await issueInvoice.focus();
  await expect(issueInvoice).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "INV-E2E-0001" })).toBeVisible();

  const amount = page.getByLabel("Amount (INR)");
  await amount.focus();
  await page.keyboard.press(selectAllShortcut);
  await page.keyboard.type("500");

  const method = page.getByLabel("Method");
  await method.focus();
  await method.selectOption("UPI");

  const reference = page.getByLabel("Reference (optional)");
  await reference.focus();
  await page.keyboard.type("KEYBOARD-UPI-001");

  const recordPayment = page.getByRole("button", { name: "Record payment" });
  await recordPayment.focus();
  const paymentFocus = await recordPayment.evaluate(element => ({
    style: getComputedStyle(element).outlineStyle,
    width: getComputedStyle(element).outlineWidth
  }));
  expect(paymentFocus.style).toBe("solid");
  expect(paymentFocus.width).toBe("3px");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Invoice fully settled.")).toBeVisible();
  const receiptPanel = page.locator(".billing-receipt");
  await expect(receiptPanel.getByText("RCT-E2E-0001")).toBeVisible();
  await expect(receiptPanel.getByText("Reconciliation reference: KEYBOARD-UPI-001")).toBeVisible();

  const printReceipt = page.getByRole("button", { name: "Print receipt" });
  await printReceipt.focus();
  await page.keyboard.press("Enter");
  const printCount = await page.evaluate(() =>
    (window as Window & { __heapCarePrintCount?: number }).__heapCarePrintCount ?? 0
  );
  expect(printCount).toBe(1);
  await expectReceiptPrintIsolation(page);
});
