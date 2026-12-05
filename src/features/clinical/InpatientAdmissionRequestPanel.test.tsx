import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  cancelInpatientAdmissionRequest,
  createInpatientAdmissionRequest,
  listInpatientAdmissionRequests
} from "../../api/heapcare";
import type { Department, InpatientAdmissionRequest } from "../../api/heapcare";
import { InpatientAdmissionRequestPanel } from "./InpatientAdmissionRequestPanel";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    cancelInpatientAdmissionRequest: vi.fn(),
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
const cancelMock = vi.mocked(cancelInpatientAdmissionRequest);

function renderPanel(status: string = "Signed") {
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
    listMock.mockResolvedValue({ items: [], page: 1, pageSize: 1, totalCount: 0, totalPages: 0 });
    createMock.mockResolvedValue(createdRequest);
    cancelMock.mockResolvedValue({
      ...createdRequest,
      status: "Cancelled",
      cancelledAtUtc: "2026-12-01T08:10:00Z",
      cancelledByIssuer: "https://identity.example.test",
      cancelledBySubject: "doctor-1",
      cancellationReason: "Clinical plan changed before review."
    });
  });

  it("does not show a request action on an unsigned encounter", () => {
    const { container } = renderPanel("InProgress");
    expect(container).toBeEmptyDOMElement();
    expect(listMock).not.toHaveBeenCalled();
  });

  it("renders and loads history only in the active workspace when other workspace instances are retained", async () => {
    render(
      <>
        <InpatientAdmissionRequestPanel
          baseUrl="https://api.example.test"
          accessToken="synthetic-token"
          tenantId="tenant-1"
          hospitalId="hospital-1"
          encounter={{ id: "encounter-1", status: "Signed" }}
          departments={departments}
          isActive={false}
        />
        <InpatientAdmissionRequestPanel
          baseUrl="https://api.example.test"
          accessToken="synthetic-token"
          tenantId="tenant-1"
          hospitalId="hospital-1"
          encounter={{ id: "encounter-1", status: "Signed" }}
          departments={departments}
          isActive={false}
        />
        <InpatientAdmissionRequestPanel
          baseUrl="https://api.example.test"
          accessToken="synthetic-token"
          tenantId="tenant-1"
          hospitalId="hospital-1"
          encounter={{ id: "encounter-1", status: "Signed" }}
          departments={departments}
          isActive
        />
      </>
    );

    expect(await screen.findByRole("heading", { name: "Request inpatient admission" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole("region", { name: "Request inpatient admission" })).toHaveLength(1));
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(1));
    expect(listMock).toHaveBeenCalledWith(
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      undefined,
      1,
      1,
      "encounter-1"
    );
  });

  it("does not render or fetch admission history in an inactive workspace", async () => {
    render(
      <>
        <InpatientAdmissionRequestPanel
          baseUrl="https://api.example.test"
          accessToken="synthetic-token"
          tenantId="tenant-1"
          hospitalId="hospital-1"
          encounter={{ id: "encounter-1", status: "Signed" }}
          departments={departments}
          isActive={false}
        />
        <InpatientAdmissionRequestPanel
          baseUrl="https://api.example.test"
          accessToken="synthetic-token"
          tenantId="tenant-1"
          hospitalId="hospital-1"
          encounter={{ id: "encounter-1", status: "Signed" }}
          departments={departments}
          isActive={false}
        />
      </>
    );

    expect(screen.queryByRole("region", { name: "Request inpatient admission" })).not.toBeInTheDocument();
    expect(listMock).not.toHaveBeenCalled();
  });

  it("refreshes a pending request after the admission team changes its decision", async () => {
    const approvedRequest = {
      ...createdRequest,
      status: "Approved",
      admissionId: "admission-1"
    } satisfies InpatientAdmissionRequest;
    listMock
      .mockResolvedValueOnce({ items: [createdRequest], page: 1, pageSize: 1, totalCount: 1, totalPages: 1 })
      .mockResolvedValueOnce({ items: [approvedRequest], page: 1, pageSize: 1, totalCount: 1, totalPages: 1 });

    renderPanel();
    expect(await screen.findByText("Pending", { selector: ".queue-status" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh status" }));

    expect(await screen.findByText("Admission approved")).toBeInTheDocument();
    expect(screen.getByText(/Bed placement remains a separate operational step/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel pending request" })).not.toBeInTheDocument();
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it("allows a failed initial status lookup to be retried without reloading the encounter", async () => {
    listMock
      .mockRejectedValueOnce(new Error("Temporary network failure"))
      .mockResolvedValueOnce({ items: [createdRequest], page: 1, pageSize: 1, totalCount: 1, totalPages: 1 });

    renderPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent("Temporary network failure");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText("Pending", { selector: ".queue-status" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it("allows the requester to cancel a pending request with a required reason", async () => {
    listMock.mockResolvedValue({
      items: [createdRequest],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1
    });
    renderPanel();
    expect(await screen.findByLabelText("Reason for cancelling pending admission request *")).toBeInTheDocument();
    const cancelButton = screen.getByRole("button", { name: "Cancel pending request" });
    expect(cancelButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Reason for cancelling pending admission request *"), {
      target: { value: "Clinical plan changed before review." }
    });
    fireEvent.click(cancelButton);
    await waitFor(() => expect(cancelMock).toHaveBeenCalledWith(
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      "request-1",
      { reason: "Clinical plan changed before review." }
    ));
    expect(await screen.findByText("Previous cancellation: Clinical plan changed before review.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Reason for cancelling pending admission request *")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit new request" })).toBeInTheDocument();
  });

  it("does not offer cancellation after an admission request is approved", async () => {
    listMock.mockResolvedValue({
      items: [{ ...createdRequest, status: "Approved", admissionId: "admission-1" }],
      page: 1,
      pageSize: 100,
      totalCount: 1,
      totalPages: 1
    });
    renderPanel();
    expect(await screen.findByText("Admission approved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel pending request" })).not.toBeInTheDocument();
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
