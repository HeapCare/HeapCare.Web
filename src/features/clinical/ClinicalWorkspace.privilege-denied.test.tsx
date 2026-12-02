import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import {
  ApiError,
  getDepartmentPatient,
  getOpdEncounterForQueue,
  listOpdPatientClinicalHistory,
  listQueue,
  signOpdEncounter,
  updateOpdEncounterNote
} from "../../api/heapcare";
import type {
  Department,
  OpdEncounter,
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
  getOpdEncounterForQueue: vi.fn(),
  listOpdPatientClinicalHistory: vi.fn(),
  listQueue: vi.fn(),
  signOpdEncounter: vi.fn(),
  updateOpdEncounterNote: vi.fn()
}));

const listQueueMock = vi.mocked(listQueue);
const getEncounterMock = vi.mocked(getOpdEncounterForQueue);
const getPatientMock = vi.mocked(getDepartmentPatient);
const historyMock = vi.mocked(listOpdPatientClinicalHistory);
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

function renderWorkspace(overrides: Partial<ComponentProps<typeof ClinicalWorkspace>> = {}) {
  const props: ComponentProps<typeof ClinicalWorkspace> = {
    baseUrl: "https://api.heapcare.test",
    accessToken: "synthetic-access-token",
    tenantId: "tenant-a",
    hospitalId: "hospital-a",
    departments: [department],
    departmentsLoading: false,
    permissions: ["encounter.read", "encounter.manage", "encounter.sign"],
    preferredDepartmentId: department.id,
    onDepartmentChange: vi.fn(),
    onBusyChange: vi.fn(),
    ...overrides
  };

  return render(<ClinicalWorkspace {...props} />);
}

describe("ClinicalWorkspace clinical privilege denial", () => {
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
    historyMock.mockResolvedValue({
      items: [],
      page: 1,
      pageSize: 25,
      totalCount: 0,
      totalPages: 0
    });
    updateNoteMock.mockImplementation(async (_baseUrl, _token, _tenant, _hospital, _encounterId, input) => ({
      ...draftEncounter,
      ...input
    }));
    signMock.mockRejectedValue(new ApiError(403));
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

    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "Refresh clinical queue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Open encounter for queue token 7" }));

    const identityConfirmation = await screen.findByLabelText(
      "I have verified the patient identity before documenting"
    );
    expect(screen.getByText("Synthetic Patient")).toBeInTheDocument();
    fireEvent.click(identityConfirmation);

    expect(await screen.findByRole("heading", { name: "OPD visit history" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open encounter for queue token 8" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The selected encounter is unavailable.");
    expect(screen.queryByText("Synthetic Patient")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("I have verified the patient identity before documenting")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Consultation note" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "OPD visit history" })).not.toBeInTheDocument();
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
