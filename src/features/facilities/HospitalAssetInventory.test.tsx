import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHospitalAsset, createHospitalAssetServiceRecord, listHospitalAssets,
  listHospitalAssetServiceDue, listHospitalAssetServiceRecords, updateHospitalAsset
} from "../../api/heapcare";
import type { HospitalAsset, HospitalAssetServiceDue } from "../../api/heapcare";
import { HospitalAssetInventory } from "./HospitalAssetInventory";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("Asset API request failed."); } },
  createHospitalAsset: vi.fn(), createHospitalAssetServiceRecord: vi.fn(),
  listHospitalAssets: vi.fn(), listHospitalAssetServiceDue: vi.fn(),
  listHospitalAssetServiceRecords: vi.fn(), updateHospitalAsset: vi.fn()
}));

const sample: HospitalAsset = {
  id:"asset-1", hospitalId:"hospital-1", assetTag:"CT-001", name:"CT Scanner",
  category:"Imaging", manufacturer:"Acme", model:"CT-64", serialNumber:"SER-001",
  acquiredOn:"2025-08-12", location:"Radiology", isActive:true,
  createdAtUtc:"2026-12-01T00:00:00Z", updatedAtUtc:"2026-12-01T00:00:00Z"
};
const page = (items:HospitalAsset[]) => ({items,page:1,pageSize:25,totalCount:items.length,totalPages:items.length?1:0});
const dueSample: HospitalAssetServiceDue = {
  hospitalId:"hospital-1", assetId:"asset-1", assetTag:"CT-001", assetName:"CT Scanner",
  category:"Imaging", location:"Radiology", isActive:true, serviceRecordId:"service-1",
  activityType:"Preventive maintenance", performedOn:"2026-06-01", nextDueOn:"2027-06-01",
  summary:"Filter changed"
};
const props = {
  baseUrl:"https://api.example.test", accessToken:"token", tenantId:"tenant-1",
  hospitalId:"hospital-1", hospitalName:"City Hospital", canRead:true,
  canManage:false, canReadServiceHistory:false, canRecordServiceHistory:false, onBusyChange:vi.fn()
};

describe("HospitalAssetInventory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listHospitalAssets).mockResolvedValue(page([sample]));
    vi.mocked(createHospitalAsset).mockResolvedValue(sample);
    vi.mocked(updateHospitalAsset).mockResolvedValue(sample);
    vi.mocked(listHospitalAssetServiceRecords).mockResolvedValue({
      items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0
    });
    vi.mocked(listHospitalAssetServiceDue).mockResolvedValue({
      items: [dueSample], page: 1, pageSize: 25, totalCount: 1, totalPages: 1
    });
    vi.mocked(createHospitalAssetServiceRecord).mockResolvedValue({
      id: "service-1", hospitalId: "hospital-1", assetId: "asset-1",
      activityType: "Preventive maintenance", referenceNumber: null, providerName: null,
      performedOn: "2026-06-01", nextDueOn: null, summary: "Filter changed",
      notes: null, createdAtUtc: "2026-06-01T00:00:00Z", updatedAtUtc: "2026-06-01T00:00:00Z"
    });
  });

  it("shows selected hospital inventory read-only when asset.read is present", async () => {
    render(<HospitalAssetInventory {...props}/>);
    expect(await screen.findByText("CT Scanner")).toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Register asset"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Edit asset"})).not.toBeInTheDocument();
    expect(listHospitalAssets).toHaveBeenCalledWith(props.baseUrl,props.accessToken,props.tenantId,props.hospitalId,"",1,25);
  });

  it("registers assets only with asset.manage", async () => {
    render(<HospitalAssetInventory {...props} canManage={true}/>);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button",{name:"Register asset"}));
    fireEvent.change(screen.getByLabelText("Asset tag *"),{target:{value:"XR-002"}});
    fireEvent.change(screen.getByLabelText("Asset name *"),{target:{value:"X-Ray Machine"}});
    fireEvent.change(screen.getByLabelText("Category *"),{target:{value:"Radiology"}});
    fireEvent.click(screen.getByRole("button",{name:"Create asset"}));
    await waitFor(()=>expect(createHospitalAsset).toHaveBeenCalledWith(props.baseUrl,props.accessToken,props.tenantId,props.hospitalId,{
      assetTag:"XR-002",name:"X-Ray Machine",category:"Radiology",manufacturer:null,model:null,
      serialNumber:null,acquiredOn:null,location:null,isActive:true
    }));
  });

  it("reads asset service history only with the separate service-read permission", async () => {
    render(<HospitalAssetInventory {...props} canReadServiceHistory={true}/>);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "View service history" }));
    await screen.findByText("No service activities have been recorded for this asset.");
    expect(listHospitalAssetServiceRecords).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "asset-1", 1, 25
    );
  });

  it("shows the service follow-up worklist only with service-read permission", async () => {
    render(<HospitalAssetInventory {...props} canReadServiceHistory={true} />);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "View service due" }));
    expect(await screen.findByText("Service follow-up worklist")).toBeInTheDocument();
    expect(await screen.findByText("Next recorded due date · 2027-06-01")).toBeInTheDocument();
    expect(listHospitalAssetServiceDue).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, 1, 25
    );
  });

  it("loads the next service follow-up page without replacing the first page", async () => {
    const firstPageItems = Array.from({ length: 25 }, (_, index) => ({
      ...dueSample,
      assetId: `asset-${index + 1}`,
      assetTag: `CT-${String(index + 1).padStart(3, "0")}`,
      assetName: `CT Scanner ${index + 1}`
    }));
    const nextPageItem: HospitalAssetServiceDue = {
      ...dueSample,
      assetId: "asset-26",
      assetTag: "XR-026",
      assetName: "Portable X-Ray"
    };
    vi.mocked(listHospitalAssetServiceDue)
      .mockResolvedValueOnce({
        items: firstPageItems, page: 1, pageSize: 25, totalCount: 26, totalPages: 2
      })
      .mockResolvedValueOnce({
        items: [nextPageItem], page: 2, pageSize: 25, totalCount: 26, totalPages: 2
      });

    render(<HospitalAssetInventory {...props} canReadServiceHistory={true} />);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "View service due" }));
    expect(await screen.findByText("Showing 25 of 26 service entries")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Load more service entries" }));
    expect(await screen.findByText("Portable X-Ray")).toBeInTheDocument();
    expect(screen.getByText("CT Scanner 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more service entries" })).not.toBeInTheDocument();
    expect(listHospitalAssetServiceDue).toHaveBeenNthCalledWith(
      2, props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, 2, 25
    );
  });

  it("shows the service follow-up worklist without exposing the register to service-only readers", async () => {
    render(<HospitalAssetInventory {...props} canRead={false} canManage={false} canReadServiceHistory={true} />);
    expect(listHospitalAssets).not.toHaveBeenCalled();
    expect(screen.getByText("ASSET SERVICE FOLLOW-UP")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Service follow-up", level: 3 })).toBeInTheDocument();
    expect(screen.queryByText("HOSPITAL ASSET REGISTER")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh assets" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Register asset" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View service due" }));
    expect(await screen.findByText("Service follow-up worklist")).toBeInTheDocument();
    expect(listHospitalAssetServiceDue).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, 1, 25
    );
  });

  it("loads older service-history pages without replacing earlier records", async () => {
    const makeRecord = (number: number) => ({
      id: "service-" + number,
      hospitalId: "hospital-1",
      assetId: "asset-1",
      activityType: "Inspection",
      referenceNumber: null,
      providerName: null,
      performedOn: "2026-12-20",
      nextDueOn: null,
      summary: "Service record " + number,
      notes: null,
      createdAtUtc: "2026-12-20T00:00:00Z",
      updatedAtUtc: "2026-12-20T00:00:00Z"
    });
    const firstPage = Array.from({ length: 25 }, (_, index) => makeRecord(index + 1));
    const secondPage = [makeRecord(26)];
    vi.mocked(listHospitalAssetServiceRecords)
      .mockResolvedValueOnce({ items: firstPage, page: 1, pageSize: 25, totalCount: 26, totalPages: 2 })
      .mockResolvedValueOnce({ items: secondPage, page: 2, pageSize: 25, totalCount: 26, totalPages: 2 });

    render(<HospitalAssetInventory {...props} canReadServiceHistory={true}/>);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "View service history" }));

    expect(await screen.findByText("Showing 25 of 26 service records")).toBeInTheDocument();
    expect(screen.getByText("Service record 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load older service records" }));

    expect(await screen.findByText("Service record 26")).toBeInTheDocument();
    expect(screen.getByText("Service record 1")).toBeInTheDocument();
    expect(screen.getByText("Showing 26 of 26 service records")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load older service records" })).not.toBeInTheDocument();
    expect(listHospitalAssetServiceRecords).toHaveBeenNthCalledWith(
      2, props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "asset-1", 2, 25
    );
  });

  it("keeps loaded service history visible when an older-page request fails", async () => {
    const firstPage = Array.from({ length: 25 }, (_, index) => ({
      id: "history-" + (index + 1),
      hospitalId: "hospital-1",
      assetId: "asset-1",
      activityType: "Maintenance",
      referenceNumber: null,
      providerName: null,
      performedOn: "2026-12-20",
      nextDueOn: null,
      summary: "Existing history " + (index + 1),
      notes: null,
      createdAtUtc: "2026-12-20T00:00:00Z",
      updatedAtUtc: "2026-12-20T00:00:00Z"
    }));
    vi.mocked(listHospitalAssetServiceRecords)
      .mockResolvedValueOnce({ items: firstPage, page: 1, pageSize: 25, totalCount: 26, totalPages: 2 })
      .mockRejectedValueOnce(new Error("History page unavailable"));

    render(<HospitalAssetInventory {...props} canReadServiceHistory={true}/>);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "View service history" }));
    expect(await screen.findByText("Existing history 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Load older service records" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("History page unavailable");
    expect(screen.getByText("Existing history 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load older service records" })).toBeInTheDocument();
  });

  it("appends a service record only with the separate record permission", async () => {
    render(<HospitalAssetInventory {...props} canRecordServiceHistory={true}/>);
    await screen.findByText("CT Scanner");
    fireEvent.click(screen.getByRole("button", { name: "Record service activity" }));
    fireEvent.change(screen.getByLabelText("Performed on *"), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByLabelText("Summary *"), { target: { value: "Filter changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Add to service history" }));
    await waitFor(() => expect(createHospitalAssetServiceRecord).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "asset-1",
      {
        activityType: "Preventive maintenance", referenceNumber: null, providerName: null,
        performedOn: "2026-06-01", nextDueOn: null, summary: "Filter changed", notes: null
      }
    ));
  });

  it("does not request data without either asset permission", () => {
    render(<HospitalAssetInventory {...props} canRead={false}/>);
    expect(listHospitalAssets).not.toHaveBeenCalled();
  });
});
