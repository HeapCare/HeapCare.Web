import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  acknowledgePharmacyHandoff,
  rejectPharmacyHandoff,
  type OpdPrescription
} from "../../api/heapcare";
import { PharmacyHandoffWorkspace } from "./PharmacyHandoffWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {},
  acknowledgePharmacyHandoff: vi.fn(),
  rejectPharmacyHandoff: vi.fn()
}));

const sample: OpdPrescription = {
  id: "rx-1",
  hospitalId: "hospital-1",
  departmentId: "department-1",
  patientId: "patient-1",
  encounterId: "encounter-1",
  prescriptionNumber: "RX-0001",
  status: "Signed",
  reissueOfPrescriptionId: null,
  prescriberIssuer: "https://identity.example.test",
  prescriberSubject: "doctor-1",
  prescriberStaffProfileId: "staff-1",
  createdAtUtc: "2026-12-21T08:00:00Z",
  signedAtUtc: "2026-12-21T08:05:00Z",
  signedByIssuer: "https://identity.example.test",
  signedBySubject: "doctor-1",
  cancelledAtUtc: null,
  cancelledByIssuer: null,
  cancelledBySubject: null,
  cancellationReason: null,
  items: [{
    id: "line-1",
    medicationCatalogueItemId: "med-1",
    medicationCode: "MED-1",
    medicationDisplayName: "Synthetic medicine",
    genericName: "Synthetic generic",
    brandName: null,
    dosageForm: "Tablet",
    strength: "500 mg",
    dose: "1 tablet",
    route: "Oral",
    frequency: "Once daily",
    durationDays: 3,
    quantity: 3,
    instructions: null,
    sortOrder: 1
  }],
  pharmacyHandoffs: [{
    id: "handoff-1",
    eventType: "PrescriptionSigned",
    status: "Pending",
    createdAtUtc: "2026-12-21T08:05:00Z",
    acknowledgedAtUtc: null
  }]
};

const props = {
  baseUrl: "https://api.example.test",
  accessToken: "pharmacy-token",
  tenantId: "tenant-1",
  hospitalId: "hospital-1",
  hospitalName: "City Hospital",
  permissions: ["pharmacy.prescription.read", "pharmacy.prescription.manage"],
  prescriptions: [sample]
};

describe("PharmacyHandoffWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(acknowledgePharmacyHandoff).mockResolvedValue({
      ...sample,
      pharmacyHandoffs: [{ ...sample.pharmacyHandoffs[0], status: "Acknowledged", acknowledgedAtUtc: "2026-12-21T08:10:00Z" }]
    });
    vi.mocked(rejectPharmacyHandoff).mockResolvedValue({
      ...sample,
      pharmacyHandoffs: [{ ...sample.pharmacyHandoffs[0], status: "Rejected", acknowledgedAtUtc: "2026-12-21T08:10:00Z" }]
    });
  });

  it("does not expose prescription details without pharmacy read permission", () => {
    render(<PharmacyHandoffWorkspace {...props} permissions={[]} />);
    expect(screen.getByText(/pharmacy prescription read permission is required/i)).toBeInTheDocument();
    expect(screen.queryByText("RX-0001")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /acknowledge/i })).not.toBeInTheDocument();
  });

  it("renders a read-only review when manage permission is absent", () => {
    render(<PharmacyHandoffWorkspace {...props} permissions={["pharmacy.prescription.read"]} />);
    expect(screen.getByText("RX-0001")).toBeInTheDocument();
    expect(screen.getByText(/pharmacy\.prescription\.manage is required/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /acknowledge/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reject/i })).not.toBeInTheDocument();
  });

  it("acknowledges only through the M14 hand-off endpoint", async () => {
    render(<PharmacyHandoffWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Acknowledge hand-off" }));

    await waitFor(() => expect(acknowledgePharmacyHandoff).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "rx-1", "handoff-1"
    ));
    expect(await screen.findByText(/acknowledged for pharmacy review/i)).toBeInTheDocument();
  });

  it("requires and trims a rejection reason before calling the API", async () => {
    render(<PharmacyHandoffWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Reject hand-off" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/rejection reason between one and 500/i);
    fireEvent.change(screen.getByLabelText("Rejection reason (required only when rejecting)"), { target: { value: "  Stock unavailable  " } });
    fireEvent.click(screen.getByRole("button", { name: "Reject hand-off" }));

    await waitFor(() => expect(rejectPharmacyHandoff).toHaveBeenCalledWith(
      props.baseUrl, props.accessToken, props.tenantId, props.hospitalId, "rx-1", "handoff-1", { reason: "Stock unavailable" }
    ));
  });

  it("does not display cancellation hand-offs as pharmacy review work", () => {
    render(<PharmacyHandoffWorkspace {...props} prescriptions={[{
      ...sample,
      status: "Cancelled",
      pharmacyHandoffs: [{ ...sample.pharmacyHandoffs[0], eventType: "PrescriptionCancelled" }]
    }]} />);
    expect(screen.getByText(/no signed prescription hand-offs/i)).toBeInTheDocument();
    expect(screen.queryByText("RX-0001")).not.toBeInTheDocument();
  });

  it("does not display a prescription supplied for another hospital", () => {
    render(<PharmacyHandoffWorkspace {...props} prescriptions={[{ ...sample, hospitalId: "other-hospital" }]} />);
    expect(screen.getByText(/no signed prescription hand-offs/i)).toBeInTheDocument();
    expect(screen.queryByText("RX-0001")).not.toBeInTheDocument();
  });
});
