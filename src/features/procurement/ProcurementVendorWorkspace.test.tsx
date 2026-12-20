import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHospitalVendor,
  listHospitalVendors,
  updateHospitalVendor
} from "../../api/heapcare";
import type { HospitalVendor } from "../../api/heapcare";
import { ProcurementVendorWorkspace } from "./ProcurementVendorWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) { super("Vendor API request failed."); }
  },
  createHospitalVendor: vi.fn(),
  listHospitalVendors: vi.fn(),
  updateHospitalVendor: vi.fn()
}));

const sample: HospitalVendor = {
  id: "vendor-1",
  hospitalId: "hospital-1",
  code: "ACME-01",
  name: "Acme Medical Supplies",
  category: "Medical supplies",
  isActive: true,
  createdAtUtc: "2026-12-20T00:00:00Z",
  updatedAtUtc: "2026-12-20T00:00:00Z"
};
const vendorPage = (items: HospitalVendor[]) => ({
  items, page: 1, pageSize: 25, totalCount: items.length, totalPages: items.length ? 1 : 0
});
const props = {
  baseUrl: "https://api.example.test",
  accessToken: "vendor-token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "City Hospital",
  canRead: true,
  canManage: false,
  isActive: true
};

describe("ProcurementVendorWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listHospitalVendors).mockResolvedValue(vendorPage([sample]));
    vi.mocked(createHospitalVendor).mockResolvedValue(sample);
    vi.mocked(updateHospitalVendor).mockResolvedValue(sample);
  });

  it("shows the hospital vendor directory read-only without manage permission", async () => {
    render(<ProcurementVendorWorkspace {...props} />);
    expect(await screen.findByText("Acme Medical Supplies")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add vendor" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(listHospitalVendors).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "", 1, 25
    );
  });

  it("creates a vendor only when the vendor-manage permission is present", async () => {
    render(<ProcurementVendorWorkspace {...props} canManage />);
    await screen.findByText("Acme Medical Supplies");
    fireEvent.click(screen.getByRole("button", { name: "Add vendor" }));
    fireEvent.change(screen.getByLabelText("Vendor code *"), { target: { value: "new-01" } });
    fireEvent.change(screen.getByLabelText("Vendor name *"), { target: { value: "New Supplies" } });
    fireEvent.change(screen.getByLabelText("Category *"), { target: { value: "Consumables" } });
    fireEvent.click(screen.getByRole("button", { name: "Create vendor" }));

    await waitFor(() => expect(createHospitalVendor).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      { code: "NEW-01", name: "New Supplies", category: "Consumables", isActive: true }
    ));
    expect(await screen.findByText("Vendor added to this hospital.")).toBeInTheDocument();
  });

  it("allows explicit vendor management without granting vendor-read access", async () => {
    render(<ProcurementVendorWorkspace {...props} canRead={false} canManage />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(listHospitalVendors).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Add vendor" }));
    fireEvent.change(screen.getByLabelText("Vendor code *"), { target: { value: "WRITE-01" } });
    fireEvent.change(screen.getByLabelText("Vendor name *"), { target: { value: "Write Only Vendor" } });
    fireEvent.change(screen.getByLabelText("Category *"), { target: { value: "Services" } });
    fireEvent.click(screen.getByRole("button", { name: "Create vendor" }));

    await waitFor(() => expect(createHospitalVendor).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId,
      { code: "WRITE-01", name: "Write Only Vendor", category: "Services", isActive: true }
    ));
    expect(listHospitalVendors).not.toHaveBeenCalled();
  });

  it("supports hospital-scoped search and pagination", async () => {
    const firstPage = { items: [sample], page: 1, pageSize: 25, totalCount: 26, totalPages: 2 };
    const secondPage = {
      items: [{ ...sample, id: "vendor-2", code: "BETA-02", name: "Beta Equipment" }],
      page: 2, pageSize: 25, totalCount: 26, totalPages: 2
    };
    vi.mocked(listHospitalVendors)
      .mockResolvedValueOnce(firstPage) // initial hospital load
      .mockResolvedValueOnce(firstPage) // search results
      .mockResolvedValueOnce(secondPage); // next page

    render(<ProcurementVendorWorkspace {...props} />);
    await screen.findByText("Acme Medical Supplies");
    fireEvent.change(screen.getByLabelText("Search vendors"), { target: { value: "beta" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(listHospitalVendors).toHaveBeenLastCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "beta", 1, 25
    ));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Beta Equipment")).toBeInTheDocument();
    expect(listHospitalVendors).toHaveBeenLastCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "beta", 2, 25
    );
  });

  it("keeps duplicate vendor code errors visible to the user", async () => {
    vi.mocked(createHospitalVendor).mockRejectedValue(new Error("Vendor code already exists in this hospital."));
    render(<ProcurementVendorWorkspace {...props} canManage />);
    await screen.findByText("Acme Medical Supplies");
    fireEvent.click(screen.getByRole("button", { name: "Add vendor" }));
    fireEvent.change(screen.getByLabelText("Vendor code *"), { target: { value: "ACME-01" } });
    fireEvent.change(screen.getByLabelText("Vendor name *"), { target: { value: "Another Acme" } });
    fireEvent.change(screen.getByLabelText("Category *"), { target: { value: "Medical supplies" } });
    fireEvent.click(screen.getByRole("button", { name: "Create vendor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Vendor code already exists in this hospital.");
  });
});
