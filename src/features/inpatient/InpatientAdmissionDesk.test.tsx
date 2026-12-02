import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveInpatientAdmissionRequest,
  listInpatientAdmissionRequests,
  rejectInpatientAdmissionRequest
} from "../../api/heapcare";
import type { InpatientAdmissionRequest } from "../../api/heapcare";
import { InpatientAdmissionDesk } from "./InpatientAdmissionDesk";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    approveInpatientAdmissionRequest: vi.fn(),
    listInpatientAdmissionRequests: vi.fn(),
    rejectInpatientAdmissionRequest: vi.fn()
  };
});

const request: InpatientAdmissionRequest = {
  id: "request-12345678",
  hospitalId: "hospital-1",
  patientId: "12345678-1234-1234-1234-123456789012",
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

const page = {
  items: [request],
  page: 1,
  pageSize: 50,
  totalCount: 1,
  totalPages: 1
};
const listMock = vi.mocked(listInpatientAdmissionRequests);
const approveMock = vi.mocked(approveInpatientAdmissionRequest);
const rejectMock = vi.mocked(rejectInpatientAdmissionRequest);

function renderDesk(permissions = ["inpatient.read", "inpatient.admission.approve"]) {
  return render(
    <InpatientAdmissionDesk
      baseUrl="https://api.example.test"
      accessToken="synthetic-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      departments={[
        { id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" },
        { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" }
      ]}
      permissions={permissions}
    />
  );
}

describe("InpatientAdmissionDesk", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listMock.mockResolvedValue(page);
    approveMock.mockResolvedValue({
      ...request,
      status: "Approved",
      approvedAtUtc: "2026-12-01T09:00:00Z",
      approvalReason: "Synthetic coordinator decision",
      admissionId: "admission-12345678"
    });
    rejectMock.mockResolvedValue({ ...request, status: "Rejected", rejectionReason: "Synthetic rejection" });
  });

  it("shows scoped request details without exposing patient demographics", async () => {
    renderDesk(["inpatient.read"]);
    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    expect(screen.getByText(/Patient identity is not disclosed in this request list/)).toBeInTheDocument();
    expect(screen.queryByText("Jane Doe")).not.toBeInTheDocument();
    expect(screen.queryByText("Review decision")).not.toBeInTheDocument();
  });

  it("requires a decision reason and an explicit approve permission", async () => {
    renderDesk();
    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Review decision"));
    expect(screen.getByRole("button", { name: "Approve admission" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Decision reason (required)"), { target: { value: "Approved by synthetic coordinator" } });
    expect(screen.getByRole("button", { name: "Approve admission" })).toBeEnabled();
  });

  it("records rejection only after an explicit reason and creates no inpatient episode", async () => {
    renderDesk();
    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Review decision"));

    const rejectButton = screen.getByRole("button", { name: "Reject request" });
    expect(rejectButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Decision reason (required)"), {
      target: { value: "Synthetic rejection: admission criteria not met." }
    });
    expect(rejectButton).toBeEnabled();
    fireEvent.click(rejectButton);

    await waitFor(() => expect(rejectMock).toHaveBeenCalledWith(
      "https://api.example.test", "synthetic-token", "tenant-1", "hospital-1", request.id,
      { reason: "Synthetic rejection: admission criteria not met." }
    ));
    expect(await screen.findByText("Admission request rejected. The decision reason has been recorded.")).toBeInTheDocument();
    expect(screen.getByText("Rejected", { selector: ".queue-status" })).toBeInTheDocument();
    expect(screen.queryByText(/Inpatient episode/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject request" })).not.toBeInTheDocument();
  });

  it("records approval and clearly keeps bed placement separate", async () => {
    renderDesk();
    fireEvent.click(await screen.findByText("Review decision"));
    fireEvent.change(screen.getByLabelText("Decision reason (required)"), { target: { value: "Synthetic approval reason" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve admission" }));
    await waitFor(() => expect(approveMock).toHaveBeenCalledWith(
      "https://api.example.test", "synthetic-token", "tenant-1", "hospital-1", request.id,
      { reason: "Synthetic approval reason" }
    ));
    expect(await screen.findByText(/Bed placement is still a separate step/)).toBeInTheDocument();
  });
});
