import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { listBillingServiceItems, listQueue } from "../../api/heapcare";
import type { Department } from "../../api/heapcare";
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

function renderBilling(overrides: Partial<ComponentProps<typeof BillingWorkspace>> = {}) {
  const props: ComponentProps<typeof BillingWorkspace> = {
    baseUrl: "https://api.heapcare.test",
    accessToken: "test-access-token",
    tenantId: "tenant-1",
    hospitalId: "hospital-1",
    departments: [departmentA, departmentB],
    departmentsLoading: false,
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

  it("explains Department and visit prerequisites before billing actions", () => {
    const { rerender } = renderBilling();
    expect(screen.getByText("Choose a department before loading billable visits.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load billable visits" })).toHaveAttribute("aria-describedby", "billing-visits-prerequisite");

    rerender(<BillingWorkspace
      baseUrl="https://api.heapcare.test"
      accessToken="test-access-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      departments={[departmentA, departmentB]}
      departmentsLoading={false}
      permissions={["billing.invoice.manage"]}
      preferredDepartmentId={departmentA.id}
      onDepartmentChange={vi.fn()}
      isActive={false}
    />);
    expect(screen.getByText("Select an eligible OPD visit before issuing an invoice.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Issue invoice" })).toHaveAttribute("aria-describedby", "billing-invoice-prerequisite");
  });

  it("explains why billable visits and invoice issuance are disabled", () => {
    const { rerender } = renderBilling();
    expect(screen.getByText("Choose a department before loading billable visits.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load billable visits" })).toHaveAttribute("aria-describedby", "billing-visits-prerequisite");

    rerender(<BillingWorkspace
      baseUrl="https://api.heapcare.test"
      accessToken="test-access-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      departments={[departmentA, departmentB]}
      departmentsLoading={false}
      permissions={["billing.invoice.manage"]}
      preferredDepartmentId={departmentA.id}
      onDepartmentChange={vi.fn()}
      isActive={false}
    />);
    expect(screen.getByText("Select an eligible OPD visit before issuing an invoice.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Issue invoice" })).toHaveAttribute("aria-describedby", "billing-invoice-prerequisite");
  });

  it("does not load visits when the workspace is inactive", () => {
    renderBilling({ preferredDepartmentId: departmentA.id, isActive: false });

    expect(screen.getByLabelText("Department")).toHaveValue(departmentA.id);
    expect(listQueueMock).not.toHaveBeenCalled();
  });
});
