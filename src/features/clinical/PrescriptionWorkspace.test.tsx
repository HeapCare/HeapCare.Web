import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  cancelOpdPrescription,
  createOpdPrescriptionDraft,
  listMedicationCatalogue,
  listOpdPrescriptionsForEncounter,
  signOpdPrescription,
  updateOpdPrescriptionDraft
} from "../../api/heapcare";
import type { MedicationCatalogueItem, OpdEncounter, OpdPrescription } from "../../api/heapcare";
import { PrescriptionWorkspace } from "./PrescriptionWorkspace";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    cancelOpdPrescription: vi.fn(),
    createOpdPrescriptionDraft: vi.fn(),
    listMedicationCatalogue: vi.fn(),
    listOpdPrescriptionsForEncounter: vi.fn(),
    signOpdPrescription: vi.fn(),
    updateOpdPrescriptionDraft: vi.fn()
  };
});

const catalogueItem: MedicationCatalogueItem = {
  id: "medication-1",
  hospitalId: "hospital-1",
  code: "SYNTH-01",
  displayName: "Synthetic catalogue item",
  genericName: "Synthetic generic",
  brandName: null,
  dosageForm: "Test tablet",
  strength: "Test strength",
  defaultRoute: "Oral",
  isActive: true
};

const encounter: OpdEncounter = {
  id: "encounter-1",
  hospitalId: "hospital-1",
  departmentId: "department-1",
  patientId: "patient-1",
  queueEntryId: "queue-1",
  status: "Signed",
  chiefComplaint: "Synthetic complaint",
  history: null,
  examination: null,
  assessment: "Synthetic assessment",
  plan: null,
  createdByIssuer: "https://identity.example.test",
  createdBySubject: "doctor-subject",
  startedAtUtc: "2026-12-01T08:00:00Z",
  signedByIssuer: "https://identity.example.test",
  signedBySubject: "doctor-subject",
  signedAtUtc: "2026-12-01T08:20:00Z",
  closedAtUtc: null,
  cancellationReason: null,
  amendments: []
};

const draft: OpdPrescription = {
  id: "prescription-1",
  hospitalId: "hospital-1",
  departmentId: "department-1",
  patientId: "patient-1",
  encounterId: "encounter-1",
  prescriptionNumber: "RX-20261201-0001",
  status: "Draft",
  reissueOfPrescriptionId: null,
  prescriberIssuer: "https://identity.example.test",
  prescriberSubject: "doctor-subject",
  prescriberStaffProfileId: "staff-1",
  createdAtUtc: "2026-12-01T08:30:00Z",
  signedAtUtc: null,
  signedByIssuer: null,
  signedBySubject: null,
  cancelledAtUtc: null,
  cancelledByIssuer: null,
  cancelledBySubject: null,
  cancellationReason: null,
  items: [{
    id: "prescription-item-1",
    medicationCatalogueItemId: catalogueItem.id,
    medicationCode: catalogueItem.code,
    medicationDisplayName: catalogueItem.displayName,
    genericName: catalogueItem.genericName,
    brandName: null,
    dosageForm: catalogueItem.dosageForm,
    strength: catalogueItem.strength,
    dose: "Clinician entered dose",
    route: "Oral",
    frequency: "Clinician entered frequency",
    durationDays: 3,
    quantity: 3,
    instructions: null,
    sortOrder: 0
  }],
  pharmacyHandoffs: []
};

function renderComposer(
  permissions = ["prescription.read", "prescription.manage", "prescription.sign", "prescription.cancel", "medication.catalogue.read"],
  status: OpdEncounter["status"] = "Signed"
) {
  return render(
    <PrescriptionWorkspace
      baseUrl="https://api.example.test"
      accessToken="synthetic-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      encounter={{ ...encounter, status }}
      permissions={permissions}
      onBusyChange={vi.fn()}
    />
  );
}

const catalogueMock = vi.mocked(listMedicationCatalogue);
const prescriptionsMock = vi.mocked(listOpdPrescriptionsForEncounter);
const createMock = vi.mocked(createOpdPrescriptionDraft);
const updateMock = vi.mocked(updateOpdPrescriptionDraft);
const signMock = vi.mocked(signOpdPrescription);
const cancelMock = vi.mocked(cancelOpdPrescription);

describe("PrescriptionWorkspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    catalogueMock.mockResolvedValue({
      items: [catalogueItem],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1
    });
    prescriptionsMock.mockResolvedValue([]);
    createMock.mockResolvedValue(draft);
    updateMock.mockResolvedValue(draft);
    signMock.mockResolvedValue({
      ...draft,
      status: "Signed",
      signedAtUtc: "2026-12-01T09:00:00Z",
      signedByIssuer: "https://identity.example.test",
      signedBySubject: "doctor-subject",
      pharmacyHandoffs: [{
        id: "handoff-1",
        eventType: "PrescriptionSigned",
        status: "Pending",
        createdAtUtc: "2026-12-01T09:00:00Z",
        acknowledgedAtUtc: null
      }]
    });
    cancelMock.mockResolvedValue({
      ...draft,
      status: "Cancelled",
      cancelledAtUtc: "2026-12-01T09:10:00Z",
      cancelledByIssuer: "https://identity.example.test",
      cancelledBySubject: "doctor-subject",
      cancellationReason: "Clinician entered cancellation reason",
      pharmacyHandoffs: [{
        id: "handoff-2",
        eventType: "PrescriptionCancelled",
        status: "Pending",
        createdAtUtc: "2026-12-01T09:10:00Z",
        acknowledgedAtUtc: null
      }]
    });
  });

  it("does not render prescription actions without a prescription permission", () => {
    const { container } = renderComposer(["encounter.read"]);
    expect(container.querySelector(".prescription-workspace")).toBeNull();
    expect(catalogueMock).not.toHaveBeenCalled();
    expect(prescriptionsMock).not.toHaveBeenCalled();
  });

  it("creates a draft only from hospital catalogue selections and clinician-entered line fields", async () => {
    renderComposer();
    expect(await screen.findByRole("option", { name: /Synthetic catalogue item/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Medication catalogue item"), {
      target: { value: catalogueItem.id }
    });
    fireEvent.change(screen.getByLabelText("Route (clinician entered)"), {
      target: { value: "Oral" }
    });
    fireEvent.change(screen.getByLabelText("Dose (clinician entered)"), {
      target: { value: "Entered by clinician" }
    });
    fireEvent.change(screen.getByLabelText("Frequency (clinician entered)"), {
      target: { value: "Entered by clinician" }
    });
    fireEvent.change(screen.getByLabelText("Duration (days)"), {
      target: { value: "4" }
    });
    fireEvent.change(screen.getByLabelText("Quantity"), {
      target: { value: "8" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Add medication line" }));
    expect(screen.getByText("Draft lines (1/20)")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Save prescription draft" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock).toHaveBeenCalledWith(
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      {
        encounterId: "encounter-1",
        reissueOfPrescriptionId: null,
        items: [{
          medicationCatalogueItemId: "medication-1",
          dose: "Entered by clinician",
          route: "Oral",
          frequency: "Entered by clinician",
          durationDays: 4,
          quantity: 8,
          instructions: null
        }]
      }
    );
    expect(await screen.findByText(/Prescription draft saved. It remains unsigned/)).toBeInTheDocument();
  });

  it("explains the verified clinician gate when API signing is denied", async () => {
    signMock.mockRejectedValueOnce(new ApiError(403));
    renderComposer();
    expect(await screen.findByRole("option", { name: /Synthetic catalogue item/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Medication catalogue item"), {
      target: { value: catalogueItem.id }
    });
    fireEvent.change(screen.getByLabelText("Route (clinician entered)"), {
      target: { value: "Oral" }
    });
    fireEvent.change(screen.getByLabelText("Dose (clinician entered)"), { target: { value: "Entered dose" } });
    fireEvent.change(screen.getByLabelText("Frequency (clinician entered)"), { target: { value: "Entered frequency" } });
    fireEvent.change(screen.getByLabelText("Duration (days)"), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText("Quantity"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Add medication line" }));
    fireEvent.click(screen.getByRole("button", { name: "Save prescription draft" }));

    const sign = await screen.findByRole("button", { name: "Review and sign prescription" });
    fireEvent.click(sign);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Signing was denied. Only the original prescriber with an active verified clinician identity"
    );
    expect(signMock).toHaveBeenCalledWith(
      "https://api.example.test", "synthetic-token", "tenant-1", "hospital-1", draft.id
    );
  });

  it("keeps read-only prescription history visible but hides edit and sign actions", async () => {
    prescriptionsMock.mockResolvedValueOnce([{
      ...draft,
      status: "Signed",
      signedAtUtc: "2026-12-01T09:00:00Z"
    }]);
    renderComposer(["prescription.read"]);

    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText("The signed prescription is immutable. Corrections require cancellation and a linked replacement draft.")).toBeInTheDocument();
    expect(screen.getByText("Synthetic catalogue item")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save prescription draft" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel signed prescription" })).not.toBeInTheDocument();
  });

  it("shows pending hand-off status after a signed prescription is cancelled", async () => {
    prescriptionsMock.mockResolvedValueOnce([{
      ...draft,
      status: "Signed",
      signedAtUtc: "2026-12-01T09:00:00Z"
    }]);
    renderComposer();

    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    fireEvent.change(screen.getByLabelText("Cancellation reason (required)"), {
      target: { value: "Clinician entered cancellation reason" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel signed prescription" }));

    await waitFor(() => expect(cancelMock).toHaveBeenCalledWith(
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      draft.id,
      { reason: "Clinician entered cancellation reason" }
    ));
    expect(await screen.findByText("PrescriptionCancelled")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.getByText(/does not confirm pharmacy acknowledgement, dispensing/)).toBeInTheDocument();
  });
});
