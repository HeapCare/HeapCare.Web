import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { getBillingReceipt, getInvoiceForVisit, listBillingPayments, listBillingServiceItems, listQueue } from "../../api/heapcare";
import type { BillingInvoice, BillingPayment, BillingReceipt, Department, QueueEntry } from "../../api/heapcare";
import { BillingWorkspace } from "./BillingWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
  },
  createBillingInvoice: vi.fn(),
  createBillingServiceItem: vi.fn(),
  getBillingReceipt: vi.fn(),
  getDailyCollectionReport: vi.fn(),
  getInvoiceForVisit: vi.fn(),
  listBillingPayments: vi.fn(),
  listBillingServiceItems: vi.fn(),
  listQueue: vi.fn(),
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
const listPaymentsMock = vi.mocked(listBillingPayments);
const getReceiptMock = vi.mocked(getBillingReceipt);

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
const operationalPayment: BillingPayment = {
  id: "payment-1", invoiceId: operationalInvoice.id, receiptNumber: "RCP-20261130-0001",
  amount: 500, method: "UPI", reference: "TXN-REF-01", paidAtUtc: "2026-11-30T05:00:00Z"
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
    hospitalName: "Akola General Hospital",
    permissions: ["billing.invoice.read"],
    preferredDepartmentId: "",
    onDepartmentChange: vi.fn(),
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
    listPaymentsMock.mockResolvedValue([]);
    getReceiptMock.mockResolvedValue(operationalReceipt);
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
    expect(screen.getByText("Operational invoice · Not a statutory tax invoice")).toBeInTheDocument();
    expect(screen.queryByText(operationalInvoice.patientId)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Print invoice" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(document.querySelector("#billing")).toHaveAttribute("data-print-target", "invoice");

    window.dispatchEvent(new Event("afterprint"));
    await waitFor(() => expect(document.querySelector("#billing")).not.toHaveAttribute("data-print-target"));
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
    expect(screen.getByText("Operational payment receipt · Not a tax invoice")).toBeInTheDocument();
    expect(screen.getByText("Reconciliation reference: TXN-REF-01")).toBeInTheDocument();
    expect(screen.queryByText(operationalReceipt.patientId)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Print receipt" }));
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(document.querySelector("#billing")).toHaveAttribute("data-print-target", "receipt");

    window.dispatchEvent(new Event("afterprint"));
    await waitFor(() => expect(document.querySelector("#billing")).not.toHaveAttribute("data-print-target"));
  });

  it("does not load visits when the workspace is inactive", () => {
    renderBilling({ preferredDepartmentId: departmentA.id, isActive: false });

    expect(screen.getByLabelText("Department")).toHaveValue(departmentA.id);
    expect(listQueueMock).not.toHaveBeenCalled();
  });
});
