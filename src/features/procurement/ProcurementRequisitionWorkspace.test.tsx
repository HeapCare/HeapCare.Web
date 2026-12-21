import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelProcurementRequisition,
  createProcurementRequisition,
  listProcurementRequisitions,
  submitProcurementRequisition
} from "../../api/heapcare";
import type { ProcurementRequisition } from "../../api/heapcare";
import { ProcurementRequisitionWorkspace } from "./ProcurementRequisitionWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) { super("Requisition API request failed."); }
  },
  cancelProcurementRequisition: vi.fn(),
  createProcurementRequisition: vi.fn(),
  listProcurementRequisitions: vi.fn(),
  submitProcurementRequisition: vi.fn()
}));

const sample: ProcurementRequisition = {
  id: "requisition-1",
  hospitalId: "hospital-1",
  requisitionNumber: "REQ-2026-0001",
  title: "Emergency consumables",
  justification: "Ward stock replenishment",
  status: "Draft",
  createdAtUtc: "2026-12-20T00:00:00Z",
  updatedAtUtc: "2026-12-20T00:00:00Z",
  lines: [{ id: "line-1", description: "Sterile gloves", quantity: 20, unit: "boxes", sortOrder: 1 }]
};

const page = (items: ProcurementRequisition[] = [sample]) => ({
  items, page: 1, pageSize: 25, totalCount: items.length, totalPages: items.length ? 1 : 0
});

const props = {
  baseUrl: "https://api.example.test",
  accessToken: "requisition-token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "City Hospital",
  canRead: true,
  canManage: false,
  isActive: true
};

describe("ProcurementRequisitionWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listProcurementRequisitions).mockResolvedValue(page());
    vi.mocked(createProcurementRequisition).mockResolvedValue(sample);
    vi.mocked(submitProcurementRequisition).mockResolvedValue({ ...sample, status: "Submitted" });
    vi.mocked(cancelProcurementRequisition).mockResolvedValue({ ...sample, status: "Cancelled" });
  });

  it("loads a hospital-scoped read-only list without manage actions", async () => {
    render(<ProcurementRequisitionWorkspace {...props} />);
    expect(await screen.findByText("Emergency consumables")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New requisition" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument();
    expect(listProcurementRequisitions).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "", 1, 25
    );
  });

  it("creates a valid draft with one or more requested lines", async () => {
    render(<ProcurementRequisitionWorkspace {...props} canManage />);
    await screen.findByText("Emergency consumables");
    fireEvent.click(screen.getByRole("button", { name: "New requisition" }));
    fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "New ward stock" } });
    fireEvent.change(screen.getByLabelText("Justification"), { target: { value: "Monthly replenishment" } });
    fireEvent.change(screen.getByLabelText("Line 1 description"), { target: { value: "Syringes" } });
    fireEvent.change(screen.getByLabelText("Line 1 quantity"), { target: { value: "12" } });
    fireEvent.change(screen.getByLabelText("Line 1 unit"), { target: { value: "boxes" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    await waitFor(() => expect(createProcurementRequisition).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      { title: "New ward stock", justification: "Monthly replenishment", lines: [{ description: "Syringes", quantity: 12, unit: "boxes" }] }
    ));
    expect(await screen.findByText("Requisition draft created.")).toBeInTheDocument();
  });

  it("rejects an incomplete line before making a create request", async () => {
    render(<ProcurementRequisitionWorkspace {...props} canManage />);
    await screen.findByText("Emergency consumables");
    fireEvent.click(screen.getByRole("button", { name: "New requisition" }));
    fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Incomplete request" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("positive quantity");
    expect(createProcurementRequisition).not.toHaveBeenCalled();
  });

  it("submits and cancels draft requisitions with an explicit cancellation reason", async () => {
    render(<ProcurementRequisitionWorkspace {...props} canManage />);
    await screen.findByText("Emergency consumables");
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    await waitFor(() => expect(submitProcurementRequisition).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, sample.id
    ));

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const reason = screen.getByLabelText("Reason");
    fireEvent.change(reason, { target: { value: "Duplicate request" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    await waitFor(() => expect(cancelProcurementRequisition).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, sample.id, { reason: "Duplicate request" }
    ));
  });

  it("keeps write-only access from reading the requisition list", async () => {
    render(<ProcurementRequisitionWorkspace {...props} canRead={false} canManage />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(listProcurementRequisitions).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "New requisition" }));
    expect(screen.getByRole("button", { name: "Save draft" })).toBeInTheDocument();
  });
});
