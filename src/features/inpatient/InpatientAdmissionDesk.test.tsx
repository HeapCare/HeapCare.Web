import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveInpatientAdmissionRequest,
  listInpatientAdmissionRequests,
  listInpatientBedBoard,
  rejectInpatientAdmissionRequest
} from "../../api/heapcare";
import type { InpatientAdmissionRequest, InpatientBedBoardPage } from "../../api/heapcare";
import { InpatientAdmissionDesk } from "./InpatientAdmissionDesk";

vi.mock("../../api/heapcare", async importOriginal => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return {
    ...actual,
    approveInpatientAdmissionRequest: vi.fn(),
    listInpatientAdmissionRequests: vi.fn(),
    listInpatientBedBoard: vi.fn(),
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
const bedBoardPage: InpatientBedBoardPage = {
  items: [
    {
      departmentId: "department-1",
      departmentName: "Medicine",
      wardId: "ward-1",
      wardName: "Ward A",
      roomId: "room-1",
      roomName: "Room A",
      bedId: "bed-1",
      bedNumber: "A-01",
      isActive: true,
      isOccupied: true
    },
    {
      departmentId: "department-1",
      departmentName: "Medicine",
      wardId: "ward-1",
      wardName: "Ward A",
      roomId: "room-1",
      roomName: "Room A",
      bedId: "bed-2",
      bedNumber: "A-02",
      isActive: true,
      isOccupied: false
    },
    {
      departmentId: "department-1",
      departmentName: "Medicine",
      wardId: "ward-1",
      wardName: "Ward A",
      roomId: "room-1",
      roomName: "Room A",
      bedId: "bed-3",
      bedNumber: "A-03",
      isActive: false,
      isOccupied: true
    }
  ],
  page: 1,
  pageSize: 100,
  totalCount: 3,
  totalPages: 1
};
const listMock = vi.mocked(listInpatientAdmissionRequests);
const bedBoardMock = vi.mocked(listInpatientBedBoard);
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
    bedBoardMock.mockResolvedValue(bedBoardPage);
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

  it("paginates the admission request list returned by the API", async () => {
    listMock
      .mockResolvedValueOnce({ ...page, page: 1, pageSize: 50, totalCount: 51, totalPages: 2 })
      .mockResolvedValueOnce({ ...page, page: 2, pageSize: 50, totalCount: 51, totalPages: 2 });

    renderDesk(["inpatient.read"]);

    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous requests" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Next requests" }));

    await waitFor(() => expect(listMock).toHaveBeenNthCalledWith(
      2,
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      "Pending",
      2,
      50
    ));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous requests" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next requests" })).toBeDisabled();
  });

  it("shows occupancy and inactive state without exposing patient or admission identity", async () => {
    renderDesk(["inpatient.read"]);
    expect(await screen.findByText("A-01")).toBeInTheDocument();
    expect(screen.getByText("Occupied by active IPD placement")).toBeInTheDocument();
    expect(screen.getByText("Unoccupied — no active IPD placement")).toBeInTheDocument();
    expect(screen.getByText("Inactive — occupied by active IPD placement")).toBeInTheDocument();
    expect(screen.getByText(/An unoccupied active bed is not necessarily cleaned, reserved, available or clinically ready/)).toBeInTheDocument();
    expect(screen.queryByText(request.patientId)).not.toBeInTheDocument();
    expect(screen.queryByText("admission-12345678")).not.toBeInTheDocument();
    expect(bedBoardMock).toHaveBeenCalledWith(
      "https://api.example.test", "synthetic-token", "tenant-1", "hospital-1", 1, 100
    );
  });

  it("marks bed occupancy busy while loading and announces its authorized bed count", async () => {
    let resolveBedBoard: ((value: InpatientBedBoardPage) => void) | undefined;
    bedBoardMock.mockImplementationOnce(() => new Promise(resolve => { resolveBedBoard = resolve; }));

    renderDesk(["inpatient.read"]);

    const region = screen.getByRole("region", { name: "Bed occupancy" });
    expect(region).toHaveAttribute("aria-busy", "true");
    expect(within(region).getByRole("status")).toHaveTextContent("Loading bed occupancy");

    resolveBedBoard?.(bedBoardPage);

    await waitFor(() => expect(region).toHaveAttribute("aria-busy", "false"));
    const count = within(region).getByText("3 beds in this authorized view.");
    expect(count).toHaveAttribute("role", "status");
    expect(count).toHaveAttribute("aria-live", "polite");
    expect(count).toHaveAttribute("aria-atomic", "true");
  });

  it("does not request or display the bed board without inpatient.read", async () => {
    renderDesk(["inpatient.admission.approve"]);
    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Bed occupancy" })).not.toBeInTheDocument();
    expect(bedBoardMock).not.toHaveBeenCalled();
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

  it("does not mark an empty admission request page as reviewed", async () => {
    listMock.mockResolvedValueOnce({ ...page, items: [], totalCount: 0, totalPages: 0 });
    renderDesk(["inpatient.read"]);

    const guide = screen.getByRole("region", { name: "Admission request workflow" });
    expect(await within(guide).findByRole("listitem", {
      name: /Step 1: Review admission requests\. No requests visible/
    })).toBeInTheDocument();
    expect(within(guide).getByText("No admission requests match this status filter. Change the filter or refresh before reviewing.")).toBeInTheDocument();
    expect(within(guide).getByRole("listitem", {
      name: /Step 2: Record a reasoned decision\. Access required/
    })).toBeInTheDocument();
  });
  it("guides read-only members through the admission boundary without exposing bed actions", async () => {
    renderDesk(["inpatient.read"]);

    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();
    const guide = screen.getByRole("region", { name: "Admission request workflow" });
    expect(within(guide).getByRole("listitem", {
      name: /Step 1: Review admission requests\. Ready to review/
    })).toBeInTheDocument();
    expect(within(guide).getByRole("listitem", {
      name: /Step 2: Record a reasoned decision\. Access required/
    })).toBeInTheDocument();
    expect(within(guide).getByRole("listitem", {
      name: /Step 4: Bed placement is separate\. Separate operation/
    })).toBeInTheDocument();
    expect(within(guide).getByText(/The occupancy board is read-only/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Approve admission" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Assign bed|Transfer bed/i })).not.toBeInTheDocument();
  });

  it("moves the admission guide from decision to episode confirmation after approval", async () => {
    renderDesk();
    expect(await screen.findByText("Synthetic admission reason")).toBeInTheDocument();

    const guide = screen.getByRole("region", { name: "Admission request workflow" });
    expect(within(guide).getByRole("listitem", {
      name: /Step 2: Record a reasoned decision\. Next step/
    })).toBeInTheDocument();
    expect(within(guide).getByRole("listitem", {
      name: /Step 3: Confirm the inpatient episode\. After approval/
    })).toBeInTheDocument();

    fireEvent.click(screen.getByText("Review decision"));
    fireEvent.change(screen.getByLabelText("Decision reason (required)"), {
      target: { value: "Synthetic coordinator approval reason" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Approve admission" }));

    const episodeMessage = await screen.findByText((_, element) =>
      element !== null &&
      element.classList.contains("inline-status") &&
      element.textContent?.includes("Inpatient episode") === true
    );
    expect(episodeMessage).toHaveTextContent("Inpatient episode ADMISSIO created.");
    await waitFor(() => {
      expect(within(guide).getByRole("listitem", {
        name: /Step 2: Record a reasoned decision\. Recorded/
      })).toBeInTheDocument();
      expect(within(guide).getByRole("listitem", {
        name: /Step 3: Confirm the inpatient episode\. Episode created/
      })).toBeInTheDocument();
    });
    expect(within(guide).getByRole("listitem", {
      name: /Step 4: Bed placement is separate\. Separate operation/
    })).toBeInTheDocument();
  });


  it("paginates the bed occupancy board in both directions and keeps the current page on refresh", async () => {
    bedBoardMock
      .mockResolvedValueOnce({ ...bedBoardPage, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ ...bedBoardPage, page: 2, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ ...bedBoardPage, page: 2, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ ...bedBoardPage, page: 1, totalCount: 101, totalPages: 2 });

    renderDesk(["inpatient.read"]);

    expect(await screen.findByText("A-01")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous beds" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Next beds" }));

    await waitFor(() => expect(bedBoardMock).toHaveBeenNthCalledWith(
      2,
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      2,
      100
    ));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous beds" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next beds" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Refresh bed board" }));

    await waitFor(() => expect(bedBoardMock).toHaveBeenNthCalledWith(
      3,
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      2,
      100
    ));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous beds" }));

    await waitFor(() => expect(bedBoardMock).toHaveBeenNthCalledWith(
      4,
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      1,
      100
    ));
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous beds" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next beds" })).toBeEnabled();
  });

  it("resets bed-board pagination when the selected hospital changes", async () => {
    bedBoardMock
      .mockResolvedValueOnce({ ...bedBoardPage, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ ...bedBoardPage, page: 2, totalCount: 101, totalPages: 2 })
      .mockResolvedValueOnce({ ...bedBoardPage, page: 1, totalCount: 3, totalPages: 1 });

    const initialProps = {
      baseUrl: "https://api.example.test",
      accessToken: "synthetic-token",
      tenantId: "tenant-1",
      hospitalId: "hospital-1",
      departments: [
        { id: "department-1", hospitalId: "hospital-1", name: "Medicine", code: "MED" },
        { id: "department-2", hospitalId: "hospital-1", name: "Cardiology", code: "CARD" }
      ],
      permissions: ["inpatient.read"]
    };
    const { rerender } = render(<InpatientAdmissionDesk {...initialProps} />);

    expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next beds" }));
    await waitFor(() => expect(bedBoardMock).toHaveBeenNthCalledWith(
      2,
      initialProps.baseUrl,
      initialProps.accessToken,
      initialProps.tenantId,
      initialProps.hospitalId,
      2,
      100
    ));
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();

    rerender(<InpatientAdmissionDesk
      {...initialProps}
      hospitalId="hospital-2"
      departments={[
        { id: "department-3", hospitalId: "hospital-2", name: "Surgery", code: "SUR" }
      ]}
    />);

    await waitFor(() => expect(bedBoardMock).toHaveBeenNthCalledWith(
      3,
      initialProps.baseUrl,
      initialProps.accessToken,
      initialProps.tenantId,
      "hospital-2",
      1,
      100
    ));
    expect(await screen.findByText("3 beds in this authorized view.")).toBeInTheDocument();
    expect(screen.getByText("A-01")).toBeInTheDocument();
  });

  it("recovers a failed bed-board read through the explicit refresh action", async () => {
    bedBoardMock
      .mockRejectedValueOnce(new Error("Bed occupancy service is unavailable."))
      .mockResolvedValueOnce(bedBoardPage);

    renderDesk(["inpatient.read"]);

    expect(await screen.findByRole("alert")).toHaveTextContent("Bed occupancy service is unavailable.");
    expect(screen.queryByText("A-01")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh bed board" }));

    expect(await screen.findByText("A-01")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(bedBoardMock).toHaveBeenCalledTimes(2);
  });

});
