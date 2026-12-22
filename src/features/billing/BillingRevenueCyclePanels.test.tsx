import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPatientBillingCharges } from "../../api/heapcare";
import { BillingRevenueCyclePanels } from "./BillingRevenueCyclePanels";

vi.mock("../../api/heapcare", async () => {
  const actual = await vi.importActual<typeof import("../../api/heapcare")>("../../api/heapcare");
  return {
    ...actual,
    listPatientBillingCharges: vi.fn()
  };
});

describe("BillingRevenueCyclePanels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listPatientBillingCharges).mockResolvedValue({
      items: [
        {
          id: "chg-1",
          hospitalId: "h-1",
          departmentId: "d-1",
          patientId: "p-1",
          encounterType: "OPD",
          queueEntryId: "q-1",
          admissionId: null,
          chargeCategory: "Procedure",
          serviceItemId: "svc-1",
          serviceCode: "PROC-1",
          description: "Dressing",
          quantity: 1,
          unitPrice: 500,
          grossAmount: 500,
          discountAmount: 0,
          provisionalTaxRatePercent: 5,
          provisionalTaxAmount: 25,
          netAmount: 525,
          status: "Pending",
          postedInvoiceId: null,
          capturedAtUtc: "2026-12-21T10:00:00Z"
        }
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
  });

  it("renders pending charges and non-statutory boundary notice", async () => {
    render(
      <BillingRevenueCyclePanels
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="t-1"
        hospitalId="h-1"
        departmentId="d-1"
        businessDate="2026-12-21"
        permissions={["billing.invoice.read", "billing.charge.manage", "billing.deposit.read", "billing.refund.read", "billing.reconciliation.read", "billing.report.read"]}
      />
    );
    await screen.findByText(/PROC-1/);
    expect(screen.getByText(/non-statutory documents only/i)).toBeInTheDocument();
  });
});
