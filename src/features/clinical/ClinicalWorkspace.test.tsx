import { fireEvent, render,screen,waitFor,within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe,expect,it,vi } from "vitest";
import { listQueue } from "../../api/heapcare";
import type { Department, QueueEntry } from "../../api/heapcare";
import { ClinicalWorkspace } from "./ClinicalWorkspace";

vi.mock("../../api/heapcare", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/heapcare")>();
  return { ...actual, listQueue: vi.fn() };
});

const listQueueMock = vi.mocked(listQueue);

const departments: Department[] = [
  { id: "department-a", hospitalId: "hospital-a", name: "Medicine", code: "MED" },
  { id: "department-b", hospitalId: "hospital-a", name: "Cardiology", code: "CARD" }
];

function renderWorkspace(values: Partial<ComponentProps<typeof ClinicalWorkspace>> = {}) {
  const onDepartmentChange = vi.fn();
  const onBusinessDateChange = vi.fn();
  const onBusyChange = vi.fn();
  const props: ComponentProps<typeof ClinicalWorkspace> = {
    baseUrl: "https://api.example.test",
    accessToken: "synthetic-test-token",
    tenantId: "tenant-a",
    hospitalId: "hospital-a",
    departments: [],
    departmentsLoading: false,
    isActive: false,
    permissions: ["encounter.read"],
    preferredDepartmentId: "",
    preferredBusinessDate: "2026-12-04",
    timeZoneId: "Asia/Kolkata",
    onDepartmentChange,
    onBusinessDateChange,
    onBusyChange,
    ...values
  };
  return { ...render(<ClinicalWorkspace {...props} />), props, onDepartmentChange, onBusinessDateChange, onBusyChange };
}

describe("ClinicalWorkspace", () => {
  it("keeps the synthetic diagnosis sandbox isolated from patient-bound encounter records", () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("MODE", "test");
    try {
      renderWorkspace();

      const sandbox = screen.getByRole("complementary", { name: "Synthetic diagnosis fixture sandbox" });
      expect(sandbox).toHaveTextContent("SYNTHETIC — NOT A VALID CLINICAL DIAGNOSIS");
      expect(sandbox).toHaveTextContent("SYN-ENC-0001");
      expect(sandbox).toHaveTextContent("not attached to a patient or real encounter");
      expect(sandbox.querySelector(".encounter-panel")).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("highlights a My work hand-off token without opening the encounter or bypassing identity confirmation", async () => {
    const target: QueueEntry = {
      id: "queue-entry-handoff-1", hospitalId: "hospital-a", departmentId: "department-a",
      queueDateLocal: "2026-12-04", tokenNumber: 12, status: "InProgress",
      checkedInAtUtc: "2026-12-04T09:00:00Z", calledAtUtc: "2026-12-04T09:05:00Z",
      startedAtUtc: "2026-12-04T09:10:00Z", completedAtUtc: null
    };
    listQueueMock.mockResolvedValue({ items: [target], page: 1, pageSize: 50, totalCount: 1, totalPages: 1 });
    const onHandoffResolved = vi.fn();

    renderWorkspace({
      departments: [departments[0]], preferredDepartmentId: "department-a", isActive: true,
      handoffQueueEntryId: target.id, onHandoffResolved
    });

    expect(await screen.findByText(/Token 12 from My work is highlighted below/)).toBeInTheDocument();
    const row = screen.getByRole("article", { name: "Clinical queue token 12" });
    expect(row).toHaveAttribute("aria-current", "true");
    expect(within(row).getByText("Selected from My work")).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Open encounter for queue token 12" })).toBeEnabled();
    expect(screen.queryByText(/I have verified the patient identity before documenting/)).not.toBeInTheDocument();
    expect(onHandoffResolved).toHaveBeenCalledWith(target.id);
  });

  it("explains when a My work hand-off is no longer in the current clinical list", async () => {
    listQueueMock.mockResolvedValue({ items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 });
    const onHandoffResolved = vi.fn();

    renderWorkspace({
      departments: [departments[0]], preferredDepartmentId: "department-a", isActive: true,
      handoffQueueEntryId: "queue-entry-stale", onHandoffResolved
    });

    expect(await screen.findByText(/no longer in the current clinical worklist/)).toBeInTheDocument();
    expect(onHandoffResolved).toHaveBeenCalledWith("queue-entry-stale");
  });
  it("marks the department worklist busy while its queue request is loading", async () => {
    let resolveQueue: ((value: Awaited<ReturnType<typeof listQueue>>) => void) | undefined;
    listQueueMock.mockReturnValueOnce(new Promise(resolve => { resolveQueue = resolve; }));

    renderWorkspace({
      departments: [departments[0]],
      preferredDepartmentId: "department-a",
      isActive: true
    });

    const worklist = screen.getByRole("region", { name: "Department worklist" });
    expect(worklist).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(1));

    resolveQueue?.({
      items: [],
      page: 1,
      pageSize: 50,
      totalCount: 0,
      totalPages: 0
    });

    await waitFor(() => expect(worklist).toHaveAttribute("aria-busy", "false"));
    expect(worklist).toHaveTextContent("No in-progress consultations or completed visits");
  });

  it("explains why the clinical queue is unavailable when no departments exist", () => {
    renderWorkspace();

    expect(screen.getByRole("heading", { name: "Outpatient consultations" })).toBeInTheDocument();
    expect(screen.getByText(/No departments are available in this hospital context/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeDisabled();
    expect(screen.getByText(/The queue view contains operational tokens only/)).toBeInTheDocument();
  });

  it("does not choose an arbitrary department when multiple departments are available", () => {
    renderWorkspace({ departments });

    expect(screen.getByLabelText("Department")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeDisabled();
    expect(screen.getByRole("option", { name: /Medicine/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Cardiology/ })).toBeInTheDocument();
  });

  it("explains that signing and amendments require a verified clinician privilege", () => {
    renderWorkspace({ permissions: ["encounter.read", "encounter.manage", "encounter.sign", "encounter.amend"] });

    expect(screen.getByText(/Signing and amendments additionally require a verified clinician identity, current professional credential and active hospital\/department clinical privilege/)).toBeInTheDocument();
  });

  it("uses the selected hospital timezone when the shared business date is absent", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));

    try {
      renderWorkspace({ preferredBusinessDate: "", timeZoneId: "Asia/Kolkata" });
      expect(screen.getByLabelText("Queue date")).toHaveValue("2026-12-03");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the clinical worklist date synchronized with shared workspace context", () => {
    const { props, rerender } = renderWorkspace({ preferredBusinessDate: "2026-12-04" });
    expect(screen.getByLabelText("Queue date")).toHaveValue("2026-12-04");

    rerender(<ClinicalWorkspace {...props} preferredBusinessDate="2026-12-05" />);
    expect(screen.getByLabelText("Queue date")).toHaveValue("2026-12-05");
  });

  it("publishes a clinical date selection to the shared workspace context", () => {
    const { onBusinessDateChange } = renderWorkspace();
    fireEvent.change(screen.getByLabelText("Queue date"), { target: { value: "2026-12-06" } });
    expect(onBusinessDateChange).toHaveBeenCalledWith("2026-12-06");
  });

  it("uses the only available department as the initial selection", () => {
    renderWorkspace({ departments: [departments[0]] });

    expect(screen.getByLabelText("Department")).toHaveValue("department-a");
    expect(screen.getByRole("button", { name: "Refresh clinical queue" })).toBeEnabled();
  });
});
