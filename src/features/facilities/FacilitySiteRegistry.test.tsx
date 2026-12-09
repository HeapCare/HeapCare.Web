import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFacilitySite, listFacilitySites, updateFacilitySite } from "../../api/heapcare";
import type { FacilitySite } from "../../api/heapcare";
import { FacilitySiteRegistry } from "./FacilitySiteRegistry";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) {
      super("Facility site API request failed.");
    }
  },
  createFacilitySite: vi.fn(),
  listFacilitySites: vi.fn(),
  updateFacilitySite: vi.fn()
}));

const primarySite: FacilitySite = {
  id: "site-hospital", name: "City Hospital", code: "CITY", siteKind: "Hospital",
  parentSiteId: null, timeZoneId: "Asia/Kolkata", isActive: true,
  careFacilities: [{
    id: "link-primary", careFacilityId: "care-facility-1",
    careFacilityName: "City Hospital Operations", careFacilityKind: "Hospital", isPrimary: true
  }]
};
const branchSite: FacilitySite = {
  id: "site-branch", name: "North Branch", code: "NORTH", siteKind: "Branch",
  parentSiteId: "site-hospital", timeZoneId: "Asia/Kolkata", isActive: true, careFacilities: []
};
const page = (items: FacilitySite[], totalCount = items.length) => ({
  items, page: 1, pageSize: 100, totalCount, totalPages: totalCount ? Math.ceil(totalCount / 100) : 0
});
const baseProps = {
  baseUrl: "https://api.example.test", accessToken: "test-token", tenantId: "tenant-a",
  canWrite: false, onBusyChange: vi.fn()
};

describe("FacilitySiteRegistry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listFacilitySites).mockResolvedValue(page([primarySite, branchSite]));
    vi.mocked(createFacilitySite).mockResolvedValue({
      id: "site-campus", name: "East Campus", code: "EAST", siteKind: "Campus",
      parentSiteId: "site-hospital", timeZoneId: "Asia/Kolkata", isActive: true, careFacilities: []
    });
    vi.mocked(updateFacilitySite).mockResolvedValue({...branchSite, name: "North Branch Updated", code: "NORTH-2"});
  });

  it("loads sites read-only without mutation or delete controls", async () => {
    render(<FacilitySiteRegistry {...baseProps} canWrite={false}/>);
    expect(await screen.findByText("City Hospital")).toBeInTheDocument();
    expect(screen.getByText("City Hospital Operations · Hospital · Primary site")).toBeInTheDocument();
    expect(screen.queryByRole("button", {name:"Add site"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button", {name:"Edit location"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button", {name:/delete/i})).not.toBeInTheDocument();
  });

  it("creates a Branch under a parent site", async () => {
    render(<FacilitySiteRegistry {...baseProps} canWrite={true}/>);
    await screen.findByText("North Branch");
    fireEvent.click(screen.getByRole("button", {name:"Add site"}));
    fireEvent.change(screen.getByLabelText("Site name *"), {target:{value:"East Service Branch"}});
    fireEvent.change(screen.getByLabelText("Site code"), {target:{value:"EAST-01"}});
    fireEvent.change(screen.getByLabelText("Site type"), {target:{value:"Branch"}});
    fireEvent.change(screen.getByLabelText("Parent site"), {target:{value:"site-hospital"}});
    fireEvent.click(screen.getByRole("button", {name:"Create site"}));
    await waitFor(() => expect(createFacilitySite).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId,
      {name:"East Service Branch",code:"EAST-01",siteKind:"Branch",parentSiteId:"site-hospital",timeZoneId:"Asia/Kolkata",isActive:true}
    ));
  });

  it("edits a Branch without changing its operating-facility relationship", async () => {
    render(<FacilitySiteRegistry {...baseProps} canWrite={true}/>);
    await screen.findByText("North Branch");
    const card = screen.getByText("North Branch").closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole("button", {name:"Edit location"}));
    fireEvent.change(screen.getByLabelText("Site name *"), {target:{value:"North Branch Updated"}});
    fireEvent.change(screen.getByLabelText("Site code"), {target:{value:"NORTH-2"}});
    fireEvent.click(screen.getByRole("button", {name:"Save site"}));
    await waitFor(() => expect(updateFacilitySite).toHaveBeenCalledWith(
      baseProps.baseUrl, baseProps.accessToken, baseProps.tenantId, branchSite.id,
      {name:"North Branch Updated",code:"NORTH-2",siteKind:"Branch",parentSiteId:"site-hospital",timeZoneId:"Asia/Kolkata",isActive:true}
    ));
  });

  it("locks primary-site type and deactivation controls", async () => {
    render(<FacilitySiteRegistry {...baseProps} canWrite={true}/>);
    await screen.findByText("City Hospital");
    const card = screen.getByText("City Hospital").closest("article");
    expect(card).not.toBeNull();
    fireEvent.click(within(card as HTMLElement).getByRole("button", {name:"Edit location"}));
    expect(screen.getByLabelText("Site type")).toBeDisabled();
    expect(screen.getByLabelText("Site is active")).toBeDisabled();
  });
});
