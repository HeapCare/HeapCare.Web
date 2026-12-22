import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acknowledgePharmacyHandoff,
  createPharmacyDispense,
  initiatePharmacyRecall,
  listMedicationCatalogue,
  listPharmacyDispenses,
  listPharmacyHandoffs,
  listPharmacyInterventions,
  listPharmacyRecalls,
  listPharmacyStockLots,
  listPharmacyStockMovements,
  receivePharmacyStockLot
} from "../../api/heapcare";
import { PharmacyWorkspace } from "./PharmacyWorkspace";

vi.mock("../../api/heapcare", async () => {
  const actual = await vi.importActual<typeof import("../../api/heapcare")>("../../api/heapcare");
  return {
    ...actual,
    acknowledgePharmacyHandoff: vi.fn(),
    rejectPharmacyHandoff: vi.fn(),
    listPharmacyHandoffs: vi.fn(),
    listPharmacyDispenses: vi.fn(),
    listPharmacyStockLots: vi.fn(),
    listPharmacyStockMovements: vi.fn(),
    listMedicationCatalogue: vi.fn(),
    listPharmacyInterventions: vi.fn(),
    listPharmacyRecalls: vi.fn(),
    createPharmacyDispense: vi.fn(),
    receivePharmacyStockLot: vi.fn(),
    initiatePharmacyRecall: vi.fn()
  };
});

describe("PharmacyWorkspace", () => {
  const baseProps = {
    baseUrl: "https://api.example.test",
    accessToken: "token",
    tenantId: "tenant-1",
    hospitalId: "hospital-1",
    hospitalName: "Central Synthetic Hospital",
    permissions: [
      "pharmacy.prescription.read",
      "pharmacy.prescription.manage",
      "pharmacy.dispense.manage",
      "pharmacy.inventory.read",
      "pharmacy.inventory.manage",
      "pharmacy.return.manage",
      "pharmacy.recall.manage",
      "medication.catalogue.read"
    ],
    isActive: true
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listPharmacyHandoffs).mockResolvedValue({
      items: [
        {
          handoffId: "h-1",
          prescriptionId: "rx-1",
          hospitalId: "hospital-1",
          departmentId: "dept-1",
          patientId: "pat-1",
          encounterId: "enc-1",
          prescriptionNumber: "RX-2026-001",
          prescriptionStatus: "Signed",
          eventType: "Signed",
          handoffStatus: "Pending",
          createdAtUtc: "2026-12-21T09:00:00Z",
          signedAtUtc: "2026-12-21T09:00:00Z",
          validUntilUtc: null,
          acknowledgedAtUtc: null,
          rejectionReason: null,
          cancelledAtUtc: null,
          cancellationReason: null,
          fulfillmentStatus: "Pending",
          openInterventionCount: 0,
          items: [
            {
              id: "item-1",
              medicationCatalogueItemId: "med-1",
              medicationCode: "PARA-500",
              medicationDisplayName: "Paracetamol 500",
              genericName: "Paracetamol",
              brandName: null,
              dosageForm: "Tablet",
              strength: "500 mg",
              dose: "1 tablet",
              route: "Oral",
              frequency: "Twice daily",
              durationDays: 5,
              prescribedQuantity: 10,
              dispensedQuantity: 0,
              reversedQuantity: 0,
              returnedQuantity: 0,
              reservedQuantity: 0,
              remainingQuantity: 10,
              instructions: null,
              sortOrder: 1
            }
          ],
          pharmacyHandoffs: []
        }
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    vi.mocked(listPharmacyDispenses).mockResolvedValue({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
    vi.mocked(listPharmacyStockLots).mockResolvedValue({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
    vi.mocked(listPharmacyStockMovements).mockResolvedValue({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
    vi.mocked(listMedicationCatalogue).mockResolvedValue({
      items: [
        {
          id: "med-1",
          hospitalId: "hospital-1",
          code: "PARA-500",
          displayName: "Paracetamol 500",
          genericName: "Paracetamol",
          brandName: null,
          dosageForm: "Tablet",
          strength: "500 mg",
          defaultRoute: "Oral",
          isActive: true
        }
      ],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    vi.mocked(listPharmacyInterventions).mockResolvedValue([]);
    vi.mocked(listPharmacyRecalls).mockResolvedValue({ items: [], page: 1, pageSize: 25, totalCount: 0, totalPages: 0 });
    vi.mocked(acknowledgePharmacyHandoff).mockResolvedValue({
      id: "rx-1",
      hospitalId: "hospital-1",
      departmentId: "dept-1",
      patientId: "pat-1",
      encounterId: "enc-1",
      reissueOfPrescriptionId: null,
      prescriptionNumber: "RX-2026-001",
      status: "Signed",
      createdAtUtc: "2026-12-21T09:00:00Z",
      signedAtUtc: "2026-12-21T09:00:00Z",
      signedBySubject: "clin-1",
      cancelledAtUtc: null,
      cancellationReason: null,
      items: [],
      pharmacyHandoffs: [
        {
          id: "h-1",
          eventType: "Signed",
          status: "Acknowledged",
          createdAtUtc: "2026-12-21T09:00:00Z",
          acknowledgedAtUtc: "2026-12-21T09:05:00Z"
        }
      ]
    } as unknown as import("../../api/heapcare").OpdPrescription);
    vi.mocked(createPharmacyDispense).mockResolvedValue({
      id: "disp-1",
      hospitalId: "hospital-1",
      departmentId: "dept-1",
      patientId: "pat-1",
      prescriptionId: "rx-1",
      prescriptionNumber: "RX-2026-001",
      dispenseNumber: "DISP-001",
      status: "Completed",
      isPartial: true,
      dispensedAtUtc: "2026-12-21T09:10:00Z",
      notes: null,
      items: []
    });
    vi.mocked(receivePharmacyStockLot).mockResolvedValue({
      id: "lot-1",
      hospitalId: "hospital-1",
      medicationCatalogueItemId: "med-1",
      medicationCode: "PARA-500",
      medicationDisplayName: "Paracetamol 500",
      genericName: "Paracetamol",
      dosageForm: "Tablet",
      strength: "500 mg",
      batchNumber: "B-2027",
      expiryDate: "2027-06-30",
      quantityOnHand: 50,
      reservedQuantity: 0,
      availableQuantity: 50,
      unitCost: 10,
      vendorReference: null,
      vendorId: null,
      grnReference: "GRN-1",
      status: "Active",
      isRecalled: false,
      recallId: null,
      recallReason: null,
      quarantineReason: null,
      receivedAtUtc: "2026-12-21T09:12:00Z"
    });
    vi.mocked(initiatePharmacyRecall).mockResolvedValue({
      id: "rec-1",
      hospitalId: "hospital-1",
      medicationCatalogueItemId: null,
      medicationCode: null,
      medicationDisplayName: null,
      batchNumber: "B-2027",
      recallNumber: "RC-001",
      reason: "Stability issue",
      regulatoryReference: null,
      status: "Active",
      lotsQuarantinedCount: 1,
      unitsQuarantined: 50,
      initiatedAtUtc: "2026-12-21T09:15:00Z",
      closedAtUtc: null,
      closureNotes: null
    });
  });

  it("loads prescription hand-offs and acknowledges pending hand-off", async () => {
    render(<PharmacyWorkspace {...baseProps} />);
    await screen.findByText("RX-2026-001");
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge hand-off" }));
    await waitFor(() => expect(acknowledgePharmacyHandoff).toHaveBeenCalledWith(
      "https://api.example.test", "token", "tenant-1", "hospital-1", "rx-1", "h-1"
    ));
  });

  it("records partial dispense from the dispense tab", async () => {
    render(<PharmacyWorkspace {...baseProps} />);
    await screen.findByText("RX-2026-001");
    fireEvent.click(screen.getByRole("tab", { name: "Dispense & Interventions" }));
    const qtyInput = await screen.findByLabelText("Dispense qty");
    fireEvent.change(qtyInput, { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Record FEFO dispense" }));
    await waitFor(() => expect(createPharmacyDispense).toHaveBeenCalledWith(
      "https://api.example.test",
      "token",
      "tenant-1",
      "hospital-1",
      "rx-1",
      expect.objectContaining({
        lines: [expect.objectContaining({ prescriptionItemId: "item-1", quantity: 4 })]
      })
    ));
  });

  it("receives FEFO stock lot and initiates batch recall", async () => {
    render(<PharmacyWorkspace {...baseProps} />);
    await screen.findByText("RX-2026-001");
    fireEvent.click(screen.getByRole("tab", { name: /Inventory & FEFO/ }));
    fireEvent.change(screen.getByLabelText("Batch number"), { target: { value: "B-2027" } });
    fireEvent.change(screen.getByLabelText("Expiry date"), { target: { value: "2027-06-30" } });
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Receive stock lot" }));
    await waitFor(() => expect(receivePharmacyStockLot).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: "Returns & Recalls" }));
    fireEvent.change(screen.getByLabelText("Batch number"), { target: { value: "B-2027" } });
    fireEvent.change(screen.getByLabelText("Recall reason"), { target: { value: "Stability issue" } });
    fireEvent.click(screen.getByRole("button", { name: "Initiate batch recall" }));
    await waitFor(() => expect(initiatePharmacyRecall).toHaveBeenCalled());
  });
});
