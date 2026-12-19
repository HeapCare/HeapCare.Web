import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHospitalAsset, listHospitalAssets, updateHospitalAsset } from "../../api/heapcare";
import type { HospitalAsset } from "../../api/heapcare";
import { HospitalAssetInventory } from "./HospitalAssetInventory";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("Asset API request failed."); } },
  createHospitalAsset: vi.fn(), listHospitalAssets: vi.fn(), updateHospitalAsset: vi.fn()
}));

const sample: HospitalAsset = {
  id:"asset-1", hospitalId:"hospital-1", assetTag:"CT-001", name:"CT Scanner",
  category:"Imaging", manufacturer:"Acme", model:"CT-64", serialNumber:"SER-001",
  acquiredOn:"2025-08-12", location:"Radiology", isActive:true,
  createdAtUtc:"2026-12-01T00:00:00Z", updatedAtUtc:"2026-12-01T00:00:00Z"
};
const page = (items:HospitalAsset[]) => ({items,page:1,pageSize:25,totalCount:items.length,totalPages:items.length?1:0});
const props = {
  baseUrl:"https://api.example.test", accessToken:"token", tenantId:"tenant-1",
  hospitalId:"hospital-1", hospitalName:"City Hospital", canRead:true,
  canManage:false, onBusyChange:vi.fn()
};

describe("HospitalAssetInventory", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listHospitalAssets).mockResolvedValue(page([sample]));
    vi.mocked(createHospitalAsset).mockResolvedValue(sample);
    vi.mocked(updateHospitalAsset).mockResolvedValue(sample);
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

  it("does not request data without either asset permission", () => {
    render(<HospitalAssetInventory {...props} canRead={false}/>);
    expect(listHospitalAssets).not.toHaveBeenCalled();
  });
});
