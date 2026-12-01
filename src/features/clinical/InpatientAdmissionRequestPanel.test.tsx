import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createInpatientAdmissionRequest,
  listInpatientAdmissionRequests
} from "../../api/heapcare";
import type { Department, InpatientAdmissionRequest } from "../../api/heapcare";
import { InpatientAdmissionRequestPanel } from "./InpatientAdmissionRequestPanel";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    createInpatientAdmissionRequest: vi.fn(),
    listInpatientAdmissionRequests: vi.fn()
  };
});

const departments: Department[] = [
  { id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" },
  { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" }
];

const createdRequest: InpatientAdmissionRequest = {
  id: "request-1",
  hospitalId: "hospital-1",
  patientId: "patient-1",
  encounterId: "encounter-1",
  sourceDepartmentId: "department-1",
  requestedDepartmentId: "department-2",
  reason: "Synthetic admission reason",
  status: "Pending",
  requestedByIssuer: "https://identity.example.test",
  requestedBySubject: "doctor-1",
  requestedAtUtc: "2026-12-01T08:00:00Z",
  approvedAtUtc: null,
  approvedByIssuer: null,
  approvedBySubject: null,
  approvalReason: null,
  rejectedAtUtc: null,
  rejectedByIssuer: null,
  rejectedBySubject: null,
  rejectionReason: null,
  cancelledAtUtc: null,
  cancelledByIssuer: null,
  cancelledBySubject: null,
  cancellationReason: null,
  admissionId: null
};

const listMock = vi.mocked(listInpatientAdmissionRequests);
const createMock = vi.mocked(createInpatientAdmissionRequest);

function renderPanel(permissions = ["inpatient.admission.request"], status: string = "Signed") {
  return render(
    <InpatientAdmissionRequestPanel
      baseUrl="https://api.example.test"
      accessToken="synthetic-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      encounter={{ id: "encounter-1", status }}
      departments={departments}
    />
  );
}

describe("InpatientAdmissionRequestPanel", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listMock.mockResolvedValue({ items: [], page: 1, pageSize: 100, totalCount: 0, totalPages: 0 });
    createMock.mockResolvedValue(createdRequest);
  });

  it("does not show a request action on an unsigned encounter", () => {
    const { container } = renderPanel(["inpatient.admission.request"], "InProgress");
    expect(container).toBeEmptyDOMElement();
    expect(listMock).not.toHaveBeenCalled();
  });

  it("submits only a reasoned request for the signed encounter", async () => {
    renderPanel();
    expect(await screen.findByRole("heading", { name: "Request inpatient admission" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Clinical reason for admission request *"), { target: { value: "Synthetic reason for inpatient care" } });
    fireEvent.change(screen.getByLabelText("Intended inpatient department (optional)"), { target: { value: "department-2" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit admission request" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledWith(
      "https://api.example.test", "synthetic-token", "tenant-1", "hospital-1",
      { encounterId: "encounter-1", reason: "Synthetic reason for inpatient care", requestedDepartmentId: "department-2" }
    ));
    expect(await screen.findByText(/awaiting an authorized decision; no bed has been allocated/)).toBeInTheDocument();
  });
});
