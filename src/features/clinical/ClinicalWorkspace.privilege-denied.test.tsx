import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import type { ComponentProps } from "react";
import {
  ApiError,
  getDepartmentPatient,
  getOpdPatientHistoricalEncounter,
  getOpdEncounterForQueue,
  listOpdPatientClinicalHistory,
  listOpdPatientPrescriptionHistory,
  listOpdPrescriptionsForEncounter,
  listQueue,
  signOpdEncounter,
  updateOpdEncounterNote
} from "../../api/heapcare";
import type {
  Department,
  OpdEncounter,
  OpdEncounterHistoryItem,
  OpdEncounterHistoryNote,
  OpdPrescriptionHistoryItem,
  Patient,
  QueueEntry
} from "../../api/heapcare";
import { ClinicalWorkspace } from "./ClinicalWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) {
      super("API error");
    }
  },
  addOpdEncounterAmendment: vi.fn(),
  cancelOpdEncounter: vi.fn(),
  closeOpdEncounter: vi.fn(),
  createOpdEncounterFromQueue: vi.fn(),
  getDepartmentPatient: vi.fn(),
  getOpdPatientHistoricalEncounter: vi.fn(),
  getOpdEncounterForQueue: vi.fn(),
  listOpdPatientClinicalHistory: vi.fn(),
  listOpdPatientPrescriptionHistory: vi.fn(),
  listOpdPrescriptionsForEncounter: vi.fn(),
  listQueue: vi.fn(),
  signOpdEncounter: vi.fn(),
  updateOpdEncounterNote: vi.fn()
}));

const listQueueMock = vi.mocked(listQueue);
const getEncounterMock = vi.mocked(getOpdEncounterForQueue);
const getPatientMock = vi.mocked(getDepartmentPatient);
const getHistoricalEncounterMock = vi.mocked(getOpdPatientHistoricalEncounter);
const historyMock = vi.mocked(listOpdPatientClinicalHistory);
const prescriptionHistoryMock = vi.mocked(listOpdPatientPrescriptionHistory);
const encounterPrescriptionsMock = vi.mocked(listOpdPrescriptionsForEncounter);
const updateNoteMock = vi.mocked(updateOpdEncounterNote);
const signMock = vi.mocked(signOpdEncounter);

const department: Department = {
  id: "department-a",
  hospitalId: "hospital-a",
  name: "General Medicine",
  code: "MED"
};

const queueEntry: QueueEntry = {
  id: "queue-entry-a",
  hospitalId: "hospital-a",
  departmentId: department.id,
  queueDateLocal: "2026-12-01",
  tokenNumber: 7,
  status: "InProgress",
  checkedInAtUtc: "2026-12-01T04:00:00Z",
  calledAtUtc: "2026-12-01T04:05:00Z",
  startedAtUtc: "2026-12-01T04:10:00Z",
  completedAtUtc: null
};

const patient: Patient = {
  id: "patient-a",
  givenName: "Synthetic",
  middleName: null,
  familyName: "Patient",
  dateOfBirth: "1985-01-01",
  hospitalId: "hospital-a",
  registeredAtUtc: "2026-12-01T03:00:00Z"
};

const draftEncounter: OpdEncounter = {
  id: "encounter-a",
  hospitalId: "hospital-a",
  departmentId: department.id,
  patientId: patient.id,
  queueEntryId: queueEntry.id,
  status: "InProgress",
  chiefComplaint: null,
  history: null,
  examination: null,
  assessment: null,
  plan: null,
  createdByIssuer: "https://identity.example.test/realms/heapcare",
  createdBySubject: "clinical-user-subject",
  startedAtUtc: "2026-12-01T04:10:00Z",
  signedByIssuer: null,
  signedBySubject: null,
  signedAtUtc: null,
  closedAtUtc: null,
  cancellationReason: null,
  amendments: []
};

const historicalVisit: OpdEncounterHistoryItem = {
  id: "historical-encounter-a",
  departmentId: department.id,
  departmentName: department.name,
  status: "Signed",
  startedAtUtc: "2026-11-20T09:00:00Z",
  signedAtUtc: "2026-11-20T09:20:00Z",
  closedAtUtc: "2026-11-20T09:25:00Z",
  hasAmendments: false
};

const historicalEncounter: OpdEncounterHistoryNote = {
  id: historicalVisit.id,
  hospitalId: "hospital-a",
  departmentId: department.id,
  status: "Signed",
  chiefComplaint: "Synthetic historical complaint",
  history: "Synthetic historical history",
  examination: "Synthetic historical examination",
  assessment: "Synthetic historical assessment",
  plan: "Synthetic historical plan",
  startedAtUtc: historicalVisit.startedAtUtc,
  signedAtUtc: historicalVisit.signedAtUtc,
  closedAtUtc: historicalVisit.closedAtUtc,
  amendments: []
};

function renderWorkspace(overrides: Partial<ComponentProps<typeof ClinicalWorkspace>> = {}) {
  const props: ComponentProps<typeof ClinicalWorkspace> = {
    baseUrl: "https://api.heapcare.test",
    accessToken: "synthetic-access-token",
    tenantId: "tenant-a",
    hospitalId: "hospital-a",
    departments: [department],
    departmentsLoading: false,
    isActive: false,
    permissions: ["encounter.read", "encounter.manage", "encounter.sign"],
    preferredDepartmentId: department.id,
    onDepartmentChange: vi.fn(),
    onBusyChange: vi.fn(),
    ...overrides
  };

  return { ...render(<ClinicalWorkspace {...props} />), props };
}

describe("ClinicalWorkspace clinical privilege denial", () => {
  it("loads the selected clinical worklist once on entry and when its department/date context changes", async () => {
    const { rerender, props } = renderWorkspace();
    expect(listQueueMock).not.toHaveBeenCalled();

    rerender(<ClinicalWorkspace {...props} isActive={true} />);
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(1));
    expect(listQueueMock).toHaveBeenLastCalledWith(
      "https://api.heapcare.test",
      "synthetic-access-token",
      "tenant-a",
      "hospital-a",
      department.id,
      expect.any(String)
    );

    // Re-renders caused by loading state must not schedule a duplicate request.
    rerender(<ClinicalWorkspace {...props} isActive={true} />);
    expect(listQueueMock).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText("Queue date"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(2));

    rerender(<ClinicalWorkspace {...props} isActive={false} />);
    rerender(<ClinicalWorkspace {...props} isActive={true} />);
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(3));
  });

  it("loads the selected clinical worklist when StrictMode replays mount effects", async () => {
    const props: ComponentProps<typeof ClinicalWorkspace> = {
      baseUrl: "https://api.heapcare.test",
      accessToken: "synthetic-access-token",
      tenantId: "tenant-a",
      hospitalId: "hospital-a",
      departments: [department],
      departmentsLoading: false,
      isActive: true,
      permissions: ["encounter.read"],
      preferredDepartmentId: department.id,
      onDepartmentChange: vi.fn(),
      onBusyChange: vi.fn()
    };

    render(
      <StrictMode>
        <ClinicalWorkspace {...props} />
      </StrictMode>
    );

    expect(await screen.findByRole("button", { name: "Open encounter for queue token 7" })).toBeInTheDocument();
  });

  it("does not auto-load without encounter-read permission or while departments are unresolved", async () => {
    const { rerender, props } = renderWorkspace({ isActive: true, departmentsLoading: true });
    expect(listQueueMock).not.toHaveBeenCalled();

    rerender(<ClinicalWorkspace {...props} departmentsLoading={false} />);
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(1));

    listQueueMock.mockClear();
    renderWorkspace({ isActive: true, permissions: ["patient.identity.read"] });
    expect(listQueueMock).not.toHaveBeenCalled();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    listQueueMock.mockResolvedValue({
      items: [queueEntry],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      totalPages: 1
    });
    getEncounterMock.mockResolvedValue(draftEncounter);
    getPatientMock.mockResolvedValue(patient);
    getHistoricalEncounterMock.mockResolvedValue(historicalEncounter);
    historyMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0
    });
    prescriptionHistoryMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0
    });
    encounterPrescriptionsMock.mockResolvedValue([]);
    updateNoteMock.mockImplementation(async (_baseUrl, _token, _tenant, _hospital, _encounterId, input) => ({
      ...draftEncounter,
      ...input
    }));
    signMock.mockRejectedValue(new ApiError(403));
  });

  it("does not auto-load without encounter-read permission", () => {
    renderWorkspace({ isActive: true, permissions: ["patient.identity.read"] });
    expect(listQueueMock).not.toHaveBeenCalled();
  });

  it("ignores a stale queue response when the selected date changes during loading", async () => {
    let resolveOldRequest: ((value: Awaited<ReturnType<typeof listQueue>>) => void) | undefined;
    const pageFor = (items: QueueEntry[]) => ({
      items,
      page: 1,
      pageSize: 50,
      totalCount: items.length,
      totalPages: items.length > 0 ? 1 : 0
    });
    const staleEntry: QueueEntry = {
      ...queueEntry,
      id: "queue-entry-stale",
      tokenNumber: 88
    };

    listQueueMock
      .mockImplementationOnce(() => new Promise(resolve => { resolveOldRequest = resolve; }))
      .mockResolvedValueOnce(pageFor([queueEntry]));

    renderWorkspace({ isActive: true });
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByLabelText("Queue date"), { target: { value: "2026-12-01" } });
    await waitFor(() => expect(listQueueMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: "Open encounter for queue token 7" })).toBeInTheDocument();

    await act(async () => {
      resolveOldRequest?.(pageFor([staleEntry]));
    });

    expect(screen.getByRole("button", { name: "Open encounter for queue token 7" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open encounter for queue token 88" })).not.toBeInTheDocument();
  });

  it("tracks the real queue-to-encounter-to-identity workflow in the clinical journey guide", async () => {
    renderWorkspace();

    const guide = screen.getByRole("region", { name: "Clinical consultation journey" });
    expect(within(guide).getByText("Select department/date")).toBeInTheDocument();
    expect(within(guide).getByText("Department worklist").closest("li")).toHaveAttribute("aria-current", "step");

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    const openButton = await screen.findByRole("button", { name: "Open encounter for queue token 7" });
    expect(within(guide).getByText("Work available")).toBeInTheDocument();

    fireEvent.click(openButton);
    await screen.findByRole("heading", { name: "Consultation note" });

    expect(within(guide).getByText("Identity confirmation required")).toBeInTheDocument();
    expect(within(guide).getByText("Confirm patient identity").closest("li")).toHaveAttribute("aria-current", "step");
    expect(within(guide).getByText(/Verify the patient's identity before viewing history/)).toBeInTheDocument();

    fireEvent.click(await screen.findByLabelText("I have verified the patient identity before documenting"));

    expect(within(guide).getByText("Draft in progress")).toBeInTheDocument();
    expect(within(guide).getByText("Consultation note").closest("li")).toHaveAttribute("aria-current", "step");
    expect(within(guide).getByText(/Review the note carefully before signing/)).toBeInTheDocument();
  });

  it("clears the previously confirmed patient context before opening another encounter, including when that request fails", async () => {
    const secondQueueEntry: QueueEntry = {
      ...queueEntry,
      id: "queue-entry-b",
      tokenNumber: 8
    };
    listQueueMock.mockResolvedValue({
      items: [queueEntry, secondQueueEntry],
      page: 1,
      pageSize: 50,
      totalCount: 2,
      totalPages: 1
    });
    getEncounterMock.mockImplementation(async (_baseUrl, _token, _tenantId, _hospitalId, selectedQueueEntryId) => {
      if (selectedQueueEntryId === queueEntry.id) return draftEncounter;
      throw new Error("The selected encounter is unavailable.");
    });

    renderWorkspace({ permissions: ["encounter.read", "encounter.manage", "encounter.sign", "patient.identity.read"] });
    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));

    const identityConfirmation = await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    );
    expect(screen.getByText("Synthetic Patient")).toBeInTheDocument();
    fireEvent.click(identityConfirmation);

    const chartSections = screen.getByRole("navigation", { name: "Patient Chart sections" });
    expect(within(chartSections).getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(chartSections).getByRole("button", { name: "Visit history" }));
    expect(await screen.findByRole("heading", { name: "OPD visit history" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open encounter for queue token 8" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The selected encounter is unavailable.");
    expect(screen.queryByText("Synthetic Patient")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("I have verified the patient identity before documenting")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Consultation note" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "OPD visit history" })).not.toBeInTheDocument();
  });

  it("clears patient history immediately when identity-read permission is revoked and reloads after it returns", async () => {
    historyMock.mockResolvedValue({
      items: [historicalVisit],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });

    const initialPermissions = [
      "encounter.read",
      "encounter.manage",
      "encounter.sign",
      "patient.identity.read"
    ];
    const { rerender, props } = renderWorkspace({ permissions: initialPermissions });

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));
    fireEvent.click(await screen.findByLabelText("I have verified the patient identity before documenting"));
    fireEvent.click(await screen.findByRole("button", { name: "Visit history" }));

    expect(await screen.findByRole("heading", { name: "OPD visit history" })).toBeInTheDocument();
    expect(historyMock).toHaveBeenCalledTimes(1);

    rerender(<ClinicalWorkspace {...props} permissions={initialPermissions.filter(permission => permission !== "patient.identity.read")} />);

    await waitFor(() => {
      expect(screen.queryByRole("heading", { name: "OPD visit history" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /View signed note from/ })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Visit history" })).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
    });
    expect(historyMock).toHaveBeenCalledTimes(1);

    rerender(<ClinicalWorkspace {...props} permissions={initialPermissions} />);

    expect(await screen.findByRole("button", { name: "Visit history" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Visit history" }));
    expect(await screen.findByRole("heading", { name: "OPD visit history" })).toBeInTheDocument();
    expect(historyMock).toHaveBeenCalledTimes(2);
    expect(historyMock).toHaveBeenLastCalledWith(
      "https://api.heapcare.test",
      "synthetic-access-token",
      "tenant-a",
      "hospital-a",
      patient.id,
      department.id,
      1,
      25
    );
  });

  it("returns to Current consultation when patient identity confirmation is removed", async () => {
    historyMock.mockResolvedValue({
      items: [historicalVisit],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    renderWorkspace({ permissions: ["encounter.read", "encounter.manage", "encounter.sign", "patient.identity.read"] });

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));
    const identityConfirmation = await screen.findByLabelText("I have verified the patient identity before documenting");
    fireEvent.click(identityConfirmation);
    fireEvent.click(await screen.findByRole("button", { name: "Visit history" }));
    expect(screen.getByRole("button", { name: "Visit history" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(identityConfirmation);
    expect(screen.queryByRole("navigation", { name: "Patient Chart sections" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "OPD visit history" })).not.toBeInTheDocument();

    fireEvent.click(identityConfirmation);
    const chartSections = await screen.findByRole("navigation", { name: "Patient Chart sections" });
    expect(within(chartSections).getByRole("button", { name: "Current consultation" })).toHaveAttribute("aria-pressed", "true");
    expect(within(chartSections).getByRole("button", { name: "Visit history" })).toBeVisible();
  });

  it("opens a prior signed note read-only after patient identity confirmation and closes it", async () => {
    historyMock.mockResolvedValue({
      items: [historicalVisit],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    const { container } = renderWorkspace({
      permissions: ["encounter.read", "encounter.manage", "encounter.sign", "patient.identity.read"]
    });

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));
    fireEvent.click(await screen.findByLabelText("I have verified the patient identity before documenting"));
    fireEvent.click(await screen.findByRole("button", { name: "Visit history" }));

    const viewButton = await screen.findByRole("button", { name: /View signed note from/ });
    fireEvent.click(viewButton);

    expect(await screen.findByRole("heading", { name: "Previous signed encounter note" })).toBeInTheDocument();
    expect(screen.getByText("Synthetic historical complaint")).toBeInTheDocument();
    expect(screen.getByText("Synthetic historical assessment")).toBeInTheDocument();
    expect(screen.getByText(/Read-only clinical record/)).toBeInTheDocument();
    const historicalViewer = screen.getByRole("region", { name: "Previous signed encounter note" });
    expect(within(historicalViewer).queryByRole("button", { name: /save|sign|amend/i })).not.toBeInTheDocument();
    expect(getHistoricalEncounterMock).toHaveBeenCalledWith(
      "https://api.heapcare.test",
      "synthetic-access-token",
      "tenant-a",
      "hospital-a",
      patient.id,
      historicalVisit.id
    );

    fireEvent.click(screen.getByRole("button", { name: "Close historical note" }));
    expect(screen.queryByRole("heading", { name: "Previous signed encounter note" })).not.toBeInTheDocument();
    expect(container.querySelector(".clinical-history-panel")).toBeInTheDocument();
  });

  it("loads read-only prescription history only after the patient identity and prescription read permissions are confirmed", async () => {
    const historicalPrescription: OpdPrescriptionHistoryItem = {
      id: "prescription-history-a",
      status: "Signed",
      signedAtUtc: "2026-11-20T09:20:00Z",
      cancelledAtUtc: null,
      cancellationReason: null,
      reissueOfPrescriptionId: null,
      items: [{
        id: "prescription-line-a",
        medicationDisplayName: "Synthetic medicine snapshot",
        genericName: "Synthetic generic",
        brandName: null,
        dosageForm: "Tablet",
        strength: "Test strength",
        dose: "Clinician entered dose",
        route: "Oral",
        frequency: "Clinician entered frequency",
        durationDays: 3,
        quantity: 6,
        instructions: null
      }]
    };
    prescriptionHistoryMock.mockResolvedValue({
      items: [historicalPrescription],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    renderWorkspace({
      isActive: true,
      permissions: [
        "encounter.read",
        "encounter.manage",
        "encounter.sign",
        "patient.identity.read",
        "prescription.read"
      ]
    });

    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));

    const identityConfirmation = await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    );
    expect(prescriptionHistoryMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Prescription history" })).not.toBeInTheDocument();

    fireEvent.click(identityConfirmation);
    fireEvent.click(await screen.findByRole("button", { name: "Prescriptions" }));

    expect(await screen.findByRole("heading", { name: "Prescription history" })).toBeInTheDocument();
    expect(await screen.findByText("Synthetic medicine snapshot")).toBeInTheDocument();
    expect(screen.getByText("Signed prescription")).toBeInTheDocument();
    expect(prescriptionHistoryMock).toHaveBeenCalledTimes(1);
    expect(prescriptionHistoryMock).toHaveBeenCalledWith(
      "https://api.heapcare.test",
      "synthetic-access-token",
      "tenant-a",
      "hospital-a",
      patient.id,
      department.id,
      1,
      25
    );
  });

  it("does not request or render historical prescriptions without the prescription read permission", async () => {
    renderWorkspace({
      isActive: true,
      permissions: [
        "encounter.read",
        "encounter.manage",
        "encounter.sign",
        "patient.identity.read"
      ]
    });

    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));
    fireEvent.click(await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    ));

    expect(screen.queryByRole("heading", { name: "Prescription history" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Prescriptions" })).not.toBeInTheDocument();
    expect(prescriptionHistoryMock).not.toHaveBeenCalled();
  });

  it("reports exactly one signed admission-request context only after identity confirmation", async () => {
    const reportAdmissionContext = vi.fn();
    getEncounterMock.mockResolvedValue({
      ...draftEncounter,
      status: "Signed",
      signedByIssuer: "https://identity.example.test/realms/heapcare",
      signedBySubject: "clinical-user-subject",
      signedAtUtc: "2026-12-01T04:20:00Z"
    });
    renderWorkspace({
      isActive: true,
      permissions: [
        "encounter.read",
        "encounter.manage",
        "encounter.sign",
        "patient.identity.read",
        "inpatient.admission.request"
      ],
      onAdmissionRequestEncounterChange: reportAdmissionContext
    });

    expect(reportAdmissionContext).toHaveBeenLastCalledWith(null);
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));

    const identityConfirmation = await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    );
    expect(reportAdmissionContext).toHaveBeenLastCalledWith(null);
    fireEvent.click(identityConfirmation);

    await waitFor(() => expect(reportAdmissionContext).toHaveBeenLastCalledWith({
      id: draftEncounter.id,
      status: "Signed"
    }));
    expect(reportAdmissionContext.mock.calls.filter(([value]) => value !== null)).toHaveLength(1);
  });

  it("rejects a historical note response from another department", async () => {
    historyMock.mockResolvedValue({
      items: [historicalVisit],
      page: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    getHistoricalEncounterMock.mockResolvedValue({
      ...historicalEncounter,
      departmentId: "different-department"
    });
    renderWorkspace({
      permissions: ["encounter.read", "encounter.manage", "encounter.sign", "patient.identity.read"]
    });

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));
    fireEvent.click(await screen.findByLabelText("I have verified the patient identity before documenting"));
    fireEvent.click(await screen.findByRole("button", { name: "Visit history" }));
    fireEvent.click(await screen.findByRole("button", { name: /View signed note from/ }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This signed visit is no longer available in the current patient context."
    );
    expect(screen.queryByRole("heading", { name: "Previous signed encounter note" })).not.toBeInTheDocument();
  });

  it("saves the draft, keeps the encounter unsigned and explains the verified privilege requirement after signing is denied", async () => {
    renderWorkspace();

    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));

    const identityConfirmation = await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    );
    fireEvent.click(identityConfirmation);

    fireEvent.change(await screen.findByLabelText("Chief complaint *"), {
      target: { value: "Synthetic test complaint" }
    });
    fireEvent.change(screen.getByLabelText("Assessment *"), {
      target: { value: "Synthetic test assessment" }
    });

    fireEvent.click(screen.getByRole("button", { name: "Review and sign" }));

    await waitFor(() => expect(updateNoteMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(signMock).toHaveBeenCalledTimes(1));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The draft note was saved, but signing was denied."
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "active verified clinician identity, in-date credential and OPD signing privilege"
    );
    expect(screen.getByRole("status", { name: "Clinical queue status: InProgress" })).toBeInTheDocument();
    expect(screen.queryByText("Encounter signed. The original note is now read-only.")).not.toBeInTheDocument();
    expect(updateNoteMock).toHaveBeenCalledWith(
      "https://api.heapcare.test",
      "synthetic-access-token",
      "tenant-a",
      "hospital-a",
      draftEncounter.id,
      {
        chiefComplaint: "Synthetic test complaint",
        history: null,
        examination: null,
        assessment: "Synthetic test assessment",
        plan: null
      }
    );
  });
});
