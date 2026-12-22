import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getInventoryValuationSummary,
  listInventoryStockLots,
  listStoreStockMovements
} from "../../api/heapcare";
import { ProcurementCompleteTabs } from "./ProcurementCompleteTabs";

vi.mock("../../api/heapcare", async () => {
  const actual = await vi.importActual<typeof import("../../api/heapcare")>("../../api/heapcare");
  return {
    ...actual,
    listInventoryStockLots: vi.fn(),
    listStoreStockMovements: vi.fn(),
    getInventoryValuationSummary: vi.fn()
  };
});

describe("ProcurementCompleteTabs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listInventoryStockLots).mockResolvedValue({
      items: [
        {
          id: "lot-1",
          hospitalId: "h-1",
          storeCode: "CENTRAL",
          departmentId: null,
          itemCode: "GLOVE-M",
          description: "Sterile Gloves M",
          unit: "Box",
          batchNumber: "B1",
          serialNumber: null,
          expiryDate: "2027-01-01",
          quantityOnHand: 6,
          unitCost: 110,
          totalCost: 660
        }
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    vi.mocked(listStoreStockMovements).mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0
    });
    vi.mocked(getInventoryValuationSummary).mockResolvedValue({
      hospitalId: "h-1",
      asOfDate: "2026-12-21",
      totalQuantityOnHand: 6,
      totalValuationAmount: 660,
      isReconciled: true
    });
  });

  it("renders store inventory lots and reconciled valuation", async () => {
    render(
      <ProcurementCompleteTabs
        activeTab="inventory"
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t-1"
        hospitalId="h-1"
        permissions={["inventory.stock.read", "inventory.stock.manage"]}
        isActive
      />
    );
    await screen.findByText(/GLOVE-M/);
    expect(screen.getByText(/Reconciled: Yes/)).toBeInTheDocument();
  });
});
