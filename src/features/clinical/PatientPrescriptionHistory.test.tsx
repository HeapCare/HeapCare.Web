import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OpdPrescriptionHistoryItem } from "../../api/heapcare";
import { PatientPrescriptionHistory } from "./PatientPrescriptionHistory";

const records: OpdPrescriptionHistoryItem[] = [
  {
    id: "prescription-signed",
    status: "Signed",
    signedAtUtc: "2026-11-20T09:20:00Z",
    cancelledAtUtc: null,
    cancellationReason: null,
    reissueOfPrescriptionId: null,
    items: [{
      id: "prescription-line-1",
      medicationDisplayName: "Synthetic medicine snapshot",
      genericName: "Synthetic generic",
      brandName: null,
      dosageForm: "Tablet",
      strength: "Test strength",
      dose: "Clinician-entered dose",
      route: "Oral",
      frequency: "Clinician-entered frequency",
      durationDays: 3,
      quantity: 6,
      instructions: "Synthetic instruction"
    }]
  },
  {
    id: "prescription-cancelled",
    status: "Cancelled",
    signedAtUtc: "2026-11-18T09:20:00Z",
    cancelledAtUtc: "2026-11-18T10:00:00Z",
    cancellationReason: "Synthetic correction reason",
    reissueOfPrescriptionId: "prescription-signed",
    items: []
  }
];

describe("PatientPrescriptionHistory", () => {
  it("renders signed and cancelled medication snapshots as read-only history", () => {
    render(
      <PatientPrescriptionHistory
        items={records}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: "Prescription history" })).toBeInTheDocument();
    expect(screen.getByText("Signed prescription")).toBeInTheDocument();
    expect(screen.getByText("Cancelled prescription")).toBeInTheDocument();
    expect(screen.getByText("Synthetic medicine snapshot")).toBeInTheDocument();
    expect(screen.getByText("Dose: Clinician-entered dose · Route: Oral · Frequency: Clinician-entered frequency")).toBeInTheDocument();
    expect(screen.getByText("Cancellation reason: Synthetic correction reason")).toBeInTheDocument();
    expect(screen.getByText(/pending pharmacy hand-off is not confirmation of acknowledgement or dispensing/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sign|cancel|dispense|edit/i })).not.toBeInTheDocument();
  });

  it("announces the loaded prescription count and marks pagination updates busy", () => {
    const { rerender } = render(
      <PatientPrescriptionHistory
        items={[records[0]]}
        totalCount={30}
        loading={false}
        loadingMore
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 30");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("region", { name: "Prescription history" })).toHaveAttribute("aria-busy", "true");

    rerender(
      <PatientPrescriptionHistory
        items={records}
        totalCount={30}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Showing 2 of 30");
    expect(screen.getByRole("region", { name: "Prescription history" })).toHaveAttribute("aria-busy", "false");
  });

  it("loads older prescriptions only when another page is available", () => {
    const onLoadMore = vi.fn();
    render(
      <PatientPrescriptionHistory
        items={[records[0]]}
        totalCount={30}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={onLoadMore}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Load older prescriptions (29 remaining)" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("offers retry only when prescription history failed with a retryable read error", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <PatientPrescriptionHistory
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error="Temporary prescription history failure."
        canRetry
        onRetry={onRetry}
        onLoadMore={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry prescription history" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <PatientPrescriptionHistory
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error="Access denied."
        canRetry={false}
        onRetry={onRetry}
        onLoadMore={vi.fn()}
      />
    );
    expect(screen.queryByRole("button", { name: "Retry prescription history" })).not.toBeInTheDocument();
  });

  it("announces loading, empty and error states", () => {
    const { rerender } = render(
      <PatientPrescriptionHistory
        items={[]}
        totalCount={0}
        loading
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading authorized prescription history…");

    rerender(
      <PatientPrescriptionHistory
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );
    expect(screen.getByText(/No signed or cancelled prescriptions are recorded/)).toBeInTheDocument();

    rerender(
      <PatientPrescriptionHistory
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error="Prescription history is unavailable."
        onLoadMore={vi.fn()}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Prescription history is unavailable.");
  });
  it("formats prescription timestamps in the selected hospital timezone across midnight", () => {
    render(
      <PatientPrescriptionHistory
        items={[{ ...records[0], signedAtUtc: "2026-12-04T20:00:00Z" }]}
        totalCount={1}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        timeZoneId="Asia/Kolkata"
      />
    );

    expect(screen.getByText(/Signed 5 Dec 2026/)).toBeInTheDocument();
  });

});
