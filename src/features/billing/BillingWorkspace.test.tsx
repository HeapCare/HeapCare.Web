import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { ApiError, createBillingInvoice, getBillingInvoicePatientIdentity, getBillingReceipt, getDailyCollectionReport, getInvoiceForVisit, listBillingPayments, listBillingServiceItems, listQueue, searchBillingPatientLedger } from "../../api/heapcare";
import type { BillingInvoice, BillingInvoicePatientIdentity, BillingPatientLedgerPage, BillingPayment, BillingReceipt, DailyCollectionReport, Department, QueueEntry } from "../../api/heapcare";
import { BillingWorkspace } from "./BillingWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(status: number) {
      super("The API request could not be completed.");
      this.status = status;
    }
  },
  createBillingInvoice: vi.fn(),
  createBillingServiceItem: vi.fn(),
  getBillingInvoicePatientIdentity: vi.fn(),
  getBillingReceipt: vi.fn(),
  getDailyCollectionReport: vi.fn(),
  getInvoiceForVisit: vi.fn(),
  listBillingPayments: vi.fn(),
  listBillingServiceItems: vi.fn(),
  listQueue: vi.fn(),
  searchBillingPatientLedger: vi.fn(),
  recordBillingPayment: vi.fn()
}));

const departmentA: Department = {
  id: "department-a",
  hospitalId: "hospital-1",
  name: "General Medicine",
  code: "MED"
};
const departmentB: Department = {
  id: "department-b",
  hospitalId: "hospital-1",
  name: "Cardiology",
  code: "CARD"
};

const listQueueMock = vi.mocked(listQueue);
const listServicesMock = vi.mocked(listBillingServiceItems);
const getInvoiceMock = vi.mocked(getInvoiceForVisit);
const getInvoicePatientIdentityMock = vi.mocked(getBillingInvoicePatientIdentity);
const createInvoiceMock = vi.mocked(createBillingInvoice);
const listPaymentsMock = vi.mocked(listBillingPayments);
const getReceiptMock = vi.mocked(getBillingReceipt);
const dailyReportMock = vi.mocked(getDailyCollectionReport);
const searchPatientLedgerMock = vi.mocked(searchBillingPatientLedger);

const billableVisit: QueueEntry = {
  id: "queue-visit-1", hospitalId: "hospital-1", departmentId: departmentA.id,
  queueDateLocal: "2026-11-30", tokenNumber: 17, status: "Completed",
  checkedInAtUtc: "2026-11-30T04:00:00Z", calledAtUtc: null,
  startedAtUtc: "2026-11-30T04:05:00Z", completedAtUtc: "2026-11-30T04:30:00Z"
};
const operationalInvoice: BillingInvoice = {
  id: "invoice-1", hospitalId: "hospital-1", queueEntryId: billableVisit.id,
  patientId: "patient-private-123", invoiceNumber: "INV-20261130-A1B2C3D4",
  issuedAtUtc: "2026-11-30T04:40:00Z", status: "PartiallyPaid",
  subtotal: 1500, amountPaid: 500, balanceDue: 1000,
  lines: [{
    id: "line-1", serviceCode: "CONSULT", description: "Consultation",
    quantity: 1, unitPrice: 1500, lineTotal: 1500
  }]
};
const billingInvoicePatientIdentity: BillingInvoicePatientIdentity = {
  patientName: "Asha Meera Patil",
  medicalRecordNumber: "AKL-MRN-000123"
};
const operationalPayment: BillingPayment = {
  id: "payment-1", invoiceId: operationalInvoice.id, receiptNumber: "RCP-20261130-0001",
  amount: 500, method: "UPI", reference: "TXN-REF-01", paidAtUtc: "2026-11-30T05:00:00Z"
};
const patientLedgerPage: BillingPatientLedgerPage = {
  items: [{
    patientName: "Asha Meera Patil",
    medicalRecordNumber: "AKL-MRN-000123",
    invoiceNumber: "INV-20261207-0001",
    issuedAtUtc: "2026-12-07T09:00:00Z",
    status: "PartiallyPaid",
    subtotal: 1500,
    amountPaid: 500,
    balanceDue: 1000
  }],
  page: 1,
  pageSize: 25,
  totalCount: 1
};
const operationalReceipt: BillingReceipt = {
  receiptNumber: operationalPayment.receiptNumber, invoiceNumber: operationalInvoice.invoiceNumber,
  hospitalId: "hospital-1", patientId: "patient-private-123", amount: 500,
  method: "UPI", reference: "TXN-REF-01", paidAtUtc: operationalPayment.paidAtUtc
};

function renderBilling(overrides: Partial<ComponentProps<typeof BillingWorkspace>> = {}) {
  const props: ComponentProps<typeof BillingWorkspace> = {
    baseUrl: "https://api.heapcare.test",
    accessToken: "test-access-token",
    tenantId: "tenant-1",
    hospitalId: "hospital-1",
    hospitalName: "Akola General Hospital",
    departments: [departmentA, departmentB],
    departmentsLoading: false,
    permissions: ["billing.invoice.read"],
    preferredDepartmentId: "",
    onDepartmentChange: vi.fn(),
    onBusinessDateChange: vi.fn(),
    isActive: true,
    ...overrides
  };

  return { ...render(<BillingWorkspace {...props} />), props };
}

describe("BillingWorkspace automatic visit loading", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listServicesMock.mockResolvedValue([]);
    getInvoiceMock.mockResolvedValue(operationalInvoice);
    getInvoicePatientIdentityMock.mockResolvedValue(billingInvoicePatientIdentity);
    searchPatientLedgerMock.mockResolvedValue(patientLedgerPage);
    listPaymentsMock.mockResolvedValue([]);
    getReceiptMock.mockResolvedValue(operationalReceipt);
    dailyReportMock.mockResolvedValue({ businessDate: "2026-12-06", timeZoneId: "Asia/Kolkata", totalCollected: 1250, byMethod: { Cash: 500, UPI: 750 }, paymentCount: 2 });
    listQueueMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      totalPages: 0
    });
  });

  it("does not report missing Department while the list is loading", () => {
    renderBilling({ departments: [], departmentsLoading: true });
    expect(screen.queryByText(/No departments are available in this hospital context/)).not.toBeInTheDocument();
    expect(screen.queryByText("Choose a department before loading billable visits.")).not.toBeInTheDocument();
  });

  it("uses the already selected Department and loads billable visits when Billing opens", async () => {
    renderBilling({ preferredDepartmentId: departmentB.id });

    expect(screen.getByLabelText("Department")).toHaveValue(departmentB.id);
    const businessDate = screen.getByLabelText("Business date") as HTMLInputElement;

    await waitFor(() => {
      expect(listQueueMock).toHaveBeenCalledWith(
        "https://api.heapcare.test",
        "test-access-token",
        "tenant-1",
        "hospital-1",
        departmentB.id,
        businessDate.value
      );
    });
  });

  it("matches a My work token in the current Billing queue and never issues an invoice automatically", async () => {
    listQueueMock.mockResolvedValue({ items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1 });
    getInvoiceMock.mockRejectedValue(new ApiError(404));
    const target = {
      tokenNumber: billableVisit.tokenNumber,
      checkedInAtUtc: billableVisit.checkedInAtUtc,
      departmentId: departmentA.id,
      businessDate: billableVisit.queueDateLocal
    };
    const onHandoffResolved = vi.fn();

    renderBilling({
      preferredDepartmentId: departmentA.id,
      preferredBusinessDate: billableVisit.queueDateLocal,
      handoffVisit: target,
      onHandoffResolved,
      permissions: ["billing.invoice.read", "billing.invoice.manage"]
    });

    expect(await screen.findByText(/Token #17 from My work is selected/)).toBeInTheDocument();
    expect(screen.getByLabelText("In-progress or completed visit")).toHaveValue(billableVisit.id);
    expect(listQueueMock).toHaveBeenCalledWith(
      "https://api.heapcare.test", "test-access-token", "tenant-1", "hospital-1",
      departmentA.id, billableVisit.queueDateLocal
    );
    await waitFor(() => expect(onHandoffResolved).toHaveBeenCalledWith(target));
    expect(createInvoiceMock).not.toHaveBeenCalled();
  });

  it("does not guess when a My work token cannot be found in the current Billing page", async () => {
    listQueueMock.mockResolvedValue({ items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 });
    const target = { tokenNumber: 17, checkedInAtUtc: billableVisit.checkedInAtUtc, departmentId: departmentA.id, businessDate: billableVisit.queueDateLocal };
    const onHandoffResolved = vi.fn();
    renderBilling({ preferredDepartmentId: departmentA.id, preferredBusinessDate: billableVisit.queueDateLocal, handoffVisit: target, onHandoffResolved });

    expect(await screen.findByText(/could not be matched in the currently loaded Billing list/)).toBeInTheDocument();
    expect(screen.getByLabelText("In-progress or completed visit")).toHaveValue("");
    expect(createInvoiceMock).not.toHaveBeenCalled();
    expect(onHandoffResolved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(2));
    expect(onHandoffResolved).not.toHaveBeenCalled();
  });

  it("forwards a manually selected business date to the shared workspace preference", () => {
    const { props } = renderBilling({ isActive: false });
    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-01" } });
    expect(props.onBusinessDateChange).toHaveBeenCalledWith("2026-12-01");
  });

  it("clears a loaded daily collection report when the selected business date changes", async () => {
    dailyReportMock.mockResolvedValue({
      businessDate: "2026-12-06",
      timeZoneId: "Asia/Kolkata",
      totalCollected: 1250,
      byMethod: { Cash: 500, UPI: 750 },
      paymentCount: 2
    });

    renderBilling({
      permissions: ["billing.report.read"],
      isActive: false
    });

    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-06" } });
    await waitFor(() => expect(screen.getByLabelText("Business date")).toHaveValue("2026-12-06"));
    fireEvent.click(screen.getByRole("button", { name: "Load daily report" }));

    expect(await screen.findByText("₹1,250.00")).toBeInTheDocument();
    expect(screen.getByText("Business date: 2026-12-06")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-07" } });

    expect(screen.getByText("Business date: 2026-12-07")).toBeInTheDocument();
    expect(screen.queryByText("₹1,250.00")).not.toBeInTheDocument();
    expect(screen.getByText("No collection report is loaded for 2026-12-07. Load the report to view this date’s collections.")).toBeInTheDocument();
  });

  it("does not let an earlier daily report request overwrite the selected date's newer report", async () => {
    let resolveFirst: ((value: DailyCollectionReport) => void) | undefined;
    let resolveSecond: ((value: DailyCollectionReport) => void) | undefined;
    dailyReportMock
      .mockImplementationOnce(() => new Promise(resolve => { resolveFirst = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveSecond = resolve; }));

    renderBilling({
      permissions: ["billing.report.read"],
      isActive: false
    });
    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-06" } });
    await waitFor(() => expect(screen.getByLabelText("Business date")).toHaveValue("2026-12-06"));

    fireEvent.click(screen.getByRole("button", { name: "Load daily report" }));
    await waitFor(() => expect(dailyReportMock).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Business date"), { target: { value: "2026-12-07" } });
    await waitFor(() => expect(screen.getByLabelText("Business date")).toHaveValue("2026-12-07"));
    fireEvent.click(screen.getByRole("button", { name: "Load daily report" }));
    await waitFor(() => expect(dailyReportMock).toHaveBeenCalledTimes(2));

    resolveSecond?.({
      businessDate: "2026-12-07",
      timeZoneId: "Asia/Kolkata",
      totalCollected: 2200,
      byMethod: { UPI: 1400 },
      paymentCount: 1
    });
    expect(await screen.findByText("₹2,200.00")).toBeInTheDocument();

    resolveFirst?.({
      businessDate: "2026-12-06",
      timeZoneId: "Asia/Kolkata",
      totalCollected: 1250,
      byMethod: { Cash: 1250 },
      paymentCount: 1
    });
    await waitFor(() => expect(screen.getByText("₹2,200.00")).toBeInTheDocument());
    expect(screen.queryByText("₹1,250")).not.toBeInTheDocument();
    expect(screen.getByText("Business date: 2026-12-07")).toBeInTheDocument();
  });

  it("forwards a manually selected Department to the shared workspace preference", () => {
    const { props } = renderBilling();
    fireEvent.change(screen.getByLabelText("Department"), { target: { value: departmentB.id } });
    expect(props.onDepartmentChange).toHaveBeenCalledWith(departmentB.id);
  });

  it("does not choose an arbitrary Department in a multi-department hospital", async () => {
    renderBilling();

    expect(screen.getByLabelText("Department")).toHaveValue("");
    expect(listQueueMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Department"), {
      target: { value: departmentA.id }
    });

    await waitFor(() => {
      expect(listQueueMock).toHaveBeenCalledWith(
        "https://api.heapcare.test",
        "test-access-token",
        "tenant-1",
        "hospital-1",
        departmentA.id,
        (screen.getByLabelText("Business date") as HTMLInputElement).value
      );
    });
  });

  it("shows a retryable request error instead of treating catalogue failure as an empty catalogue", async () => {
    const serviceItem = {
      id: "service-item-retry",
      hospitalId: "hospital-1",
      code: "CONSULT",
      name: "Consultation",
      category: "Consultation",
      unitPrice: 500,
      isActive: true
    };
    listServicesMock
      .mockRejectedValueOnce(new Error("Billing catalogue is temporarily unavailable."))
      .mockResolvedValueOnce([serviceItem]);

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"]
    });

    expect(await screen.findByRole("alert")).toHaveTextContent("Billing catalogue is temporarily unavailable.");
    expect(screen.queryByText("No active billing services are available. Ask a billing catalogue administrator to configure services.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Retry catalogue load" }));

    expect(await screen.findByLabelText("Quantity for Consultation")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(listServicesMock).toHaveBeenCalledTimes(2);
  });

  it("shows a successful empty state when the catalogue contains only inactive services", async () => {
    listServicesMock.mockResolvedValue([{
      id: "service-item-inactive",
      hospitalId: "hospital-1",
      code: "OLD",
      name: "Inactive consultation",
      category: "Consultation",
      unitPrice: 500,
      isActive: false
    }]);

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"]
    });

    expect(await screen.findByText("No active billing services are available. Ask a billing catalogue administrator to configure services.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Quantity for Inactive consultation")).not.toBeInTheDocument();
    expect(document.querySelector(".billing-service-list")).not.toBeInTheDocument();
  });

  it("does not report an empty billing catalogue while its authorized request is loading", () => {
    listServicesMock.mockReturnValue(new Promise<Awaited<ReturnType<typeof listBillingServiceItems>>>(() => undefined));
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"]
    });

    expect(screen.getByText("Loading billing service catalogue…")).toBeInTheDocument();
    expect(screen.queryByText(/No active billing services are available/)).not.toBeInTheDocument();
    expect(screen.queryByText("No active services are available. Ask a billing catalogue administrator to configure services.")).not.toBeInTheDocument();
  });

  it("explains Department and visit prerequisites before billing actions", async () => {
    const { rerender } = renderBilling();
    expect(screen.getByText("Choose a department before loading billable visits.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load billable visits" })).toHaveAttribute("aria-describedby", "billing-visits-prerequisite");

    rerender(<BillingWorkspace
      baseUrl="https://api.heapcare.test"
      accessToken="test-access-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      hospitalName="Akola General Hospital"
      departments={[departmentA, departmentB]}
      departmentsLoading={false}
      permissions={["billing.invoice.manage"]}
      preferredDepartmentId={departmentA.id}
      onDepartmentChange={vi.fn()}
      onBusinessDateChange={vi.fn()}
      isActive={false}
    />);
    expect(await screen.findByText("Select an eligible OPD visit before issuing an invoice.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Issue invoice" })).toHaveAttribute("aria-describedby", "billing-invoice-prerequisite");
  });

  it("prints only the selected operational invoice without displaying internal patient identifiers", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    const print = vi.fn();
    Object.defineProperty(window, "print", { configurable: true, value: print });
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();
    expect(screen.getByText("Akola General Hospital")).toBeInTheDocument();
    expect(screen.getByText("Consultation")).toBeInTheDocument();
    expect(screen.getByText("Hospital billing invoice")).toBeInTheDocument();
    expect(screen.queryByText(/DEMO|NOT A TAX INVOICE/i)).not.toBeInTheDocument();
    expect(screen.queryByText(operationalInvoice.patientId)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Print invoice" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(document.querySelector("#billing")).toHaveAttribute("data-print-target", "invoice");

    window.dispatchEvent(new Event("afterprint"));
    await waitFor(() => expect(document.querySelector("#billing")).not.toHaveAttribute("data-print-target"));
  });

  it("formats payment history timestamps in the hospital timezone", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    listPaymentsMock.mockResolvedValue([operationalPayment]);

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByRole("heading", { name: "Payment history" })).toBeInTheDocument();
    expect(screen.getByText(/30 Nov 2026, 10:30 am/)).toBeInTheDocument();
    expect(screen.getByText(/₹500\.00 · UPI/)).toBeInTheDocument();
  });

  it("prints only the selected payment receipt and does not expose PatientId", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    listPaymentsMock.mockResolvedValue([operationalPayment]);
    const print = vi.fn();
    Object.defineProperty(window, "print", { configurable: true, value: print });
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });
    fireEvent.click(await screen.findByRole("button", { name: "View receipt" }));

    expect(await screen.findByText(operationalReceipt.receiptNumber)).toBeInTheDocument();
    expect(screen.getByText("Payment receipt for recorded settlement")).toBeInTheDocument();
    expect(screen.queryByText(/DEMO|NOT A TAX INVOICE/i)).not.toBeInTheDocument();
    expect(screen.getByText("Reconciliation reference: TXN-REF-01")).toBeInTheDocument();
    expect(screen.queryByText(operationalReceipt.patientId)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Print receipt" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(document.querySelector("#billing")).toHaveAttribute("data-print-target", "receipt");

    window.dispatchEvent(new Event("afterprint"));
    await waitFor(() => expect(document.querySelector("#billing")).not.toHaveAttribute("data-print-target"));
  });

  it("clears unsent payment amount and reference when switching visits", async () => {
    const secondVisit: QueueEntry = {
      ...billableVisit,
      id: "queue-visit-2",
      tokenNumber: 18
    };
    const secondInvoice: BillingInvoice = {
      ...operationalInvoice,
      id: "invoice-2",
      queueEntryId: secondVisit.id,
      invoiceNumber: "INV-20261130-SECOND"
    };
    listQueueMock.mockResolvedValue({
      items: [billableVisit, secondVisit],
      page: 1,
      pageSize: 50,
      totalCount: 2,
      totalPages: 1
    });
    getInvoiceMock.mockImplementation(async (_baseUrl, _accessToken, _tenantId, _hospitalId, queueEntryId) =>
      queueEntryId === billableVisit.id ? operationalInvoice : secondInvoice
    );

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage", "billing.payment.manage"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    const visitSelect = await screen.findByLabelText("In-progress or completed visit");
    fireEvent.change(visitSelect, { target: { value: billableVisit.id } });
    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Amount (INR)"), { target: { value: "250" } });
    fireEvent.change(screen.getByLabelText("Reference (optional)"), { target: { value: "VISIT-1-REF" } });
    expect((screen.getByLabelText("Amount (INR)") as HTMLInputElement).value).toBe("250");
    expect(screen.getByLabelText("Reference (optional)")).toHaveValue("VISIT-1-REF");

    fireEvent.change(visitSelect, { target: { value: secondVisit.id } });
    expect(await screen.findByRole("heading", { name: secondInvoice.invoiceNumber })).toBeInTheDocument();
    expect((screen.getByLabelText("Amount (INR)") as HTMLInputElement).value).toBe("");
    expect(screen.getByLabelText("Reference (optional)")).toHaveValue("");
  });

  it("clears unsent service quantities when switching visits", async () => {
    const secondVisit: QueueEntry = {
      ...billableVisit,
      id: "queue-visit-2",
      tokenNumber: 18
    };
    const serviceItem = {
      id: "service-item-1",
      hospitalId: "hospital-1",
      code: "CONSULT",
      name: "Consultation",
      category: "Consultation",
      unitPrice: 500,
      isActive: true
    };
    listServicesMock.mockResolvedValue([serviceItem]);
    listQueueMock.mockResolvedValue({
      items: [billableVisit, secondVisit],
      page: 1,
      pageSize: 50,
      totalCount: 2,
      totalPages: 1
    });
    getInvoiceMock.mockRejectedValue(new ApiError(404));

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    const visitSelect = await screen.findByLabelText("In-progress or completed visit");
    fireEvent.change(visitSelect, { target: { value: billableVisit.id } });
    const quantity = await screen.findByLabelText("Quantity for Consultation");
    fireEvent.change(quantity, { target: { value: "2" } });
    expect((quantity as HTMLInputElement).value).toBe("2");

    fireEvent.change(visitSelect, { target: { value: secondVisit.id } });
    await waitFor(() => expect((screen.getByLabelText("Quantity for Consultation") as HTMLInputElement).value).toBe("0"));
  });

  it("does not load visits when the workspace is inactive", () => {
    renderBilling({ preferredDepartmentId: departmentA.id, isActive: false });

    expect(screen.getByLabelText("Department")).toHaveValue(departmentA.id);
    expect(listQueueMock).not.toHaveBeenCalled();
  });

  it("shows the invoice step as checking while the existing invoice lookup is pending", async () => {
    let completeLookup: ((invoice: BillingInvoice) => void) | undefined;
    getInvoiceMock.mockImplementation(() => new Promise<BillingInvoice>(resolve => {
      completeLookup = resolve;
    }));
    listQueueMock.mockResolvedValue({
      items: [billableVisit],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      totalPages: 1
    });

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage"],
      isActive: false
    });
    const journey = screen.getByRole("region", { name: "Your billing workflow" });
    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    const visitSelect = await screen.findByLabelText("In-progress or completed visit");
    fireEvent.change(visitSelect, { target: { value: billableVisit.id } });

    await waitFor(() => expect(getInvoiceMock).toHaveBeenCalled());
    expect(within(journey).getByRole("listitem", {
      name: /Step 3: Review or issue the invoice\. Checking/
    })).toBeInTheDocument();

    completeLookup?.(operationalInvoice);
    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();
    await waitFor(() => expect(within(journey).getByRole("listitem", {
      name: /Step 3: Review or issue the invoice\. Complete/
    })).toBeInTheDocument());
  });

  it("guides a cashier through visit, invoice and payment without exposing patient identity", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      totalPages: 1
    });
    getInvoiceMock.mockResolvedValue(operationalInvoice);
    listPaymentsMock.mockResolvedValue([operationalPayment]);

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.invoice.manage", "billing.payment.manage"],
      isActive: false
    });

    const journey = screen.getByRole("region", { name: "Your billing workflow" });
    expect(within(journey).getByRole("listitem", {
      name: /Step 1: Choose a department and date\. Complete/
    })).toBeInTheDocument();
    expect(within(journey).getByRole("listitem", {
      name: /Step 2: Load and choose an OPD visit\. Next step/
    })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    const visitSelect = await screen.findByLabelText("In-progress or completed visit");
    fireEvent.change(visitSelect, { target: { value: billableVisit.id } });

    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();
    await waitFor(() => {
      expect(within(journey).getByRole("listitem", {
        name: /Step 2: Load and choose an OPD visit\. Complete/
      })).toBeInTheDocument();
      expect(within(journey).getByRole("listitem", {
        name: /Step 3: Review or issue the invoice\. Complete/
      })).toBeInTheDocument();
      expect(within(journey).getByRole("listitem", {
        name: /Step 4: Record payment or close the bill\. Next step/
      })).toBeInTheDocument();
    });

    expect(within(journey).getByText(/Balance due ₹1,000/)).toBeInTheDocument();
    expect(screen.queryByText(operationalInvoice.patientId)).not.toBeInTheDocument();
    expect(screen.queryByText(operationalReceipt.patientId)).not.toBeInTheDocument();
  });

  it("shows only Name and the selected-Hospital MRN when both permissions are present", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByText("Asha Meera Patil")).toBeInTheDocument();
    expect(screen.getByText("AKL-MRN-000123")).toBeInTheDocument();
    expect(screen.queryByText("1990-01-02")).not.toBeInTheDocument();
    expect(getInvoicePatientIdentityMock).toHaveBeenCalledWith(
      "https://api.heapcare.test",
      "test-access-token",
      "tenant-1",
      "hospital-1",
      operationalInvoice.id
    );

    const identityPanel = screen.getByRole("region", { name: "Authorized patient identity" });
    const invoiceDocument = document.querySelector(".billing-invoice") as HTMLElement;
    expect(identityPanel).toBeInTheDocument();
    expect(within(invoiceDocument).queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(within(invoiceDocument).queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("never requests or renders billing patient identity without billing.patient.identity.read", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();
    expect(getInvoicePatientIdentityMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("region", { name: "Authorized patient identity" })).not.toBeInTheDocument();
    expect(screen.queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(screen.queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("does not treat invoice-manage as a substitute for the explicit invoice-read identity grant", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.manage", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByRole("heading", { name: operationalInvoice.invoiceNumber })).toBeInTheDocument();
    expect(getInvoicePatientIdentityMock).not.toHaveBeenCalled();
    expect(screen.queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(screen.queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("fails closed when the API rejects the composite patient identity permission check", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    getInvoicePatientIdentityMock.mockRejectedValue(new ApiError(404));

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });

    expect(await screen.findByText("Patient identity is unavailable for this invoice in your current access scope.")).toBeInTheDocument();
    expect(screen.queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(screen.queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("keeps authorized patient identity outside the printable invoice document", async () => {
    listQueueMock.mockResolvedValue({
      items: [billableVisit], page: 1, pageSize: 50, totalCount: 1, totalPages: 1
    });
    const print = vi.fn();
    Object.defineProperty(window, "print", { configurable: true, value: print });

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.click(screen.getByRole("button", { name: "Load billable visits" }));
    fireEvent.change(await screen.findByLabelText("In-progress or completed visit"), {
      target: { value: billableVisit.id }
    });
    expect(await screen.findByText("AKL-MRN-000123")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Print invoice" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));

    const invoiceDocument = document.querySelector(".billing-invoice") as HTMLElement;
    expect(within(invoiceDocument).queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(within(invoiceDocument).queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("searches and displays the scoped patient billing ledger only with both billing permissions", async () => {
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    const searchInput = screen.getByLabelText("Patient name prefix or exact hospital MRN");
    fireEvent.change(searchInput, { target: { value: "Asha" } });
    fireEvent.click(screen.getByRole("button", { name: "Search ledger" }));

    expect(await screen.findByText("INV-20261207-0001")).toBeInTheDocument();
    expect(screen.getByText("Asha Meera Patil")).toBeInTheDocument();
    expect(screen.getByText("AKL-MRN-000123")).toBeInTheDocument();
    expect(screen.queryByText("1990-01-02")).not.toBeInTheDocument();
    expect(searchPatientLedgerMock).toHaveBeenCalledWith(
      "https://api.heapcare.test",
      "test-access-token",
      "tenant-1",
      "hospital-1",
      { searchText: "Asha", departmentId: departmentA.id, page: 1, pageSize: 25 }
    );
    expect(screen.getByRole("region", { name: "Patient billing ledger results" })).toBeInTheDocument();
  });

  it("keeps the current ledger page visible and announces busy/count changes while the next page loads", async () => {
    const firstPage: BillingPatientLedgerPage = { ...patientLedgerPage, totalCount: 30 };
    let resolveNextPage!: (page: BillingPatientLedgerPage) => void;
    const nextPage = new Promise<BillingPatientLedgerPage>(resolve => {
      resolveNextPage = resolve;
    });
    searchPatientLedgerMock
      .mockResolvedValueOnce(firstPage)
      .mockImplementationOnce(() => nextPage);

    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.change(screen.getByLabelText("Patient name prefix or exact hospital MRN"), {
      target: { value: "Asha" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Search ledger" }));

    const results = await screen.findByRole("region", { name: "Patient billing ledger results" });
    expect(await within(results).findByText("INV-20261207-0001")).toBeInTheDocument();
    expect(results).toHaveAttribute("aria-busy", "false");
    expect(within(results).getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(within(results).getByRole("status")).toHaveTextContent("Showing 1 of 30 matching ledger rows");

    fireEvent.click(within(results).getByRole("button", { name: "Next" }));

    expect(results).toHaveAttribute("aria-busy", "true");
    expect(within(results).getByText("INV-20261207-0001")).toBeInTheDocument();
    expect(within(results).getByRole("status")).toHaveTextContent("Showing 1 of 30 matching ledger rows");
    expect(screen.getByText("Updating the authorized patient ledger results…")).toBeInTheDocument();

    resolveNextPage({
      ...patientLedgerPage,
      page: 2,
      totalCount: 30,
      items: [{
        ...patientLedgerPage.items[0],
        invoiceNumber: "INV-20261207-0002"
      }]
    });

    await waitFor(() => expect(results).toHaveAttribute("aria-busy", "false"));
    expect(await within(results).findByText("INV-20261207-0002")).toBeInTheDocument();
    expect(within(results).getByRole("status")).toHaveTextContent("Page 2 of 2");
  });

  it("does not render or call patient ledger search without billing.patient.identity.read", () => {
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read"],
      isActive: false
    });

    expect(screen.queryByRole("region", { name: "Patient-wise billing ledger" })).not.toBeInTheDocument();
    expect(searchPatientLedgerMock).not.toHaveBeenCalled();
  });

  it("shows a generic unavailable message when the billing ledger API denies access", async () => {
    searchPatientLedgerMock.mockRejectedValue(new ApiError(404));
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.invoice.read", "billing.patient.identity.read"],
      isActive: false
    });

    fireEvent.change(screen.getByLabelText("Patient name prefix or exact hospital MRN"), {
      target: { value: "Asha" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Search ledger" }));

    expect(await screen.findByText("Patient billing ledger is unavailable for your current Hospital/Department access.")).toBeInTheDocument();
    expect(screen.queryByText("Asha Meera Patil")).not.toBeInTheDocument();
    expect(screen.queryByText("AKL-MRN-000123")).not.toBeInTheDocument();
  });

  it("blocks manual billable-visit loading when billing invoice read is not assigned", () => {
    renderBilling({
      preferredDepartmentId: departmentA.id,
      permissions: ["billing.report.read"],
      isActive: false
    });

    expect(screen.getByText(/does not have billing invoice read access/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load billable visits" })).toBeDisabled();
    expect(listQueueMock).not.toHaveBeenCalled();
    const journey = screen.getByRole("region", { name: "Your billing workflow" });
    expect(within(journey).getByRole("listitem", {
      name: /Step 2: Load and choose an OPD visit\. Access needed/
    })).toBeInTheDocument();
  });

});
