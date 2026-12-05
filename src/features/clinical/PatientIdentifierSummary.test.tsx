import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPatientIdentifiers } from "../../api/heapcare";
import { PatientIdentifierSummary } from "./PatientIdentifierSummary";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number) { super("API error"); }
  },
  listPatientIdentifiers: vi.fn()
}));

const readIdentifiers = vi.mocked(listPatientIdentifiers);
const patientIdentifier = {
  id: "identifier-1",
  patientId: "patient-1",
  hospitalId: "hospital-1",
  typeCode: "MRN",
  value: "HC-000012",
  assignedAtUtc: "2026-12-05T08:00:00Z"
};

function renderSummary(permissions: string[] = ["patient.identifier.read"]) {
  return render(
    <PatientIdentifierSummary
      baseUrl="https://api.example.test"
      accessToken="synthetic-token"
      tenantId="tenant-1"
      hospitalId="hospital-1"
      patientId="patient-1"
      permissions={permissions}
    />
  );
}

describe("PatientIdentifierSummary", () => {
  beforeEach(() => vi.resetAllMocks());

  it("does not request or expose identifiers without the explicit read permission", async () => {
    const { container } = renderSummary([]);
    await waitFor(() => expect(readIdentifiers).not.toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("loads identifiers only for the selected hospital patient", async () => {
    readIdentifiers.mockResolvedValueOnce([patientIdentifier]);
    renderSummary();

    expect(await screen.findByText(/HC-000012/)).toBeInTheDocument();
    expect(screen.getByText("Medical record number", { exact: true })).toBeInTheDocument();
    expect(readIdentifiers).toHaveBeenCalledWith(
      "https://api.example.test",
      "synthetic-token",
      "tenant-1",
      "hospital-1",
      "patient-1"
    );
  });

  it("does not display identifier types outside the hospital MRN", async () => {
    readIdentifiers.mockResolvedValueOnce([
      patientIdentifier,
      { ...patientIdentifier, id: "identifier-2", typeCode: "NATIONAL-ID", value: "SENSITIVE-12345" }
    ]);
    renderSummary();

    expect(await screen.findByText(/HC-000012/)).toBeInTheDocument();
    expect(screen.queryByText(/SENSITIVE-12345/)).not.toBeInTheDocument();
  });

  it("rejects identifiers returned for another patient or hospital", async () => {
    readIdentifiers.mockResolvedValueOnce([
      { ...patientIdentifier, patientId: "patient-2" }
    ]);
    renderSummary();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Hospital identifiers did not match the selected patient context."
    );
    expect(screen.queryByText(/HC-000012/)).not.toBeInTheDocument();
  });

  it("allows a failed identifier read to be retried", async () => {
    readIdentifiers.mockRejectedValueOnce(new Error("network failure"))
      .mockResolvedValueOnce([patientIdentifier]);
    renderSummary();

    fireEvent.click(await screen.findByRole("button", { name: "Retry identifier lookup" }));
    expect(await screen.findByText(/HC-000012/)).toBeInTheDocument();
    await waitFor(() => expect(readIdentifiers).toHaveBeenCalledTimes(2));
  });
});
