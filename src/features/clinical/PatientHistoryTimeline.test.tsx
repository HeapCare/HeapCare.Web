import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OpdEncounterHistoryItem } from "../../api/heapcare";
import { PatientHistoryTimeline } from "./PatientHistoryTimeline";

const visits: OpdEncounterHistoryItem[] = [
  {
    id: "encounter-1",
    departmentId: "department-1",
    departmentName: "Medicine",
    status: "Signed",
    startedAtUtc: "2026-11-20T10:00:00Z",
    signedAtUtc: "2026-11-20T10:15:00Z",
    closedAtUtc: null,
    hasAmendments: true
  },
  {
    id: "encounter-2",
    departmentId: "department-1",
    departmentName: "Medicine",
    status: "InProgress",
    startedAtUtc: "2026-11-18T09:00:00Z",
    signedAtUtc: null,
    closedAtUtc: null,
    hasAmendments: false
  }
];

describe("PatientHistoryTimeline", () => {
  it("renders only the summary metadata returned by the clinical history API", () => {
    render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: "OPD visit history" })).toBeInTheDocument();
    expect(screen.getAllByText("Medicine")).toHaveLength(2);
    expect(screen.getByText("Signed")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("Amended")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
    expect(screen.queryByText(/assessment|prescription|patient name/i)).not.toBeInTheDocument();
  });

  it("uses readable labels for encounter status values and unknown future statuses", () => {
    render(
      <PatientHistoryTimeline
        items={[
          { ...visits[0], status: "InProgress" },
          { ...visits[1], id: "encounter-3", status: "Closed" },
          { ...visits[1], id: "encounter-4", status: "AwaitingReview" }
        ]}
        totalCount={3}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("Closed")).toBeInTheDocument();
    expect(screen.getByText("Awaiting Review")).toBeInTheDocument();
  });

  it("announces loading and empty states", () => {
    const { rerender } = render(
      <PatientHistoryTimeline
        items={[]}
        totalCount={0}
        loading
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Loading authorized visit history…");

    rerender(
      <PatientHistoryTimeline
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByText("No OPD visits are recorded for this patient in the selected department.")).toBeInTheDocument();
  });

  it("offers retry only for a retryable first-page history error", () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <PatientHistoryTimeline
        items={[]}
        totalCount={0}
        loading={false}
        loadingMore={false}
        error="Temporary history service failure."
        canRetry
        onRetry={onRetry}
        onLoadMore={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry visit history" }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <PatientHistoryTimeline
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
    expect(screen.queryByRole("button", { name: "Retry visit history" })).not.toBeInTheDocument();
  });

  it("announces the loaded visit count and marks pagination updates busy", () => {
    const { rerender } = render(
      <PatientHistoryTimeline
        items={[visits[0]]}
        totalCount={30}
        loading={false}
        loadingMore
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 30");
    expect(screen.getByRole("status")).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("region", { name: "OPD visit history" })).toHaveAttribute("aria-busy", "true");

    rerender(
      <PatientHistoryTimeline
        items={visits}
        totalCount={30}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("status")).toHaveTextContent("Showing 2 of 30");
    expect(screen.getByRole("region", { name: "OPD visit history" })).toHaveAttribute("aria-busy", "false");
  });

  it("loads older visits only when a next page is available", () => {
    const onLoadMore = vi.fn();
    render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={30}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={onLoadMore}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Load older visits (28 remaining)" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it("opens Signed and Closed historical encounter notes only when the current chart can read them", () => {
    const onViewNote = vi.fn();
    const closedVisit: OpdEncounterHistoryItem = {
      ...visits[1],
      id: "encounter-closed",
      status: "Closed",
      closedAtUtc: "2026-11-18T09:30:00Z"
    };
    render(
      <PatientHistoryTimeline
        items={[visits[0], closedVisit]}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        canViewNotes
        openingNoteId={null}
        onViewNote={onViewNote}
      />
    );

    const noteButtons = screen.getAllByRole("button", { name: /View encounter note from/ });
    expect(noteButtons).toHaveLength(2);
    expect(noteButtons[0]).toHaveTextContent("View encounter note");
    expect(noteButtons[1]).toHaveTextContent("View encounter note");
    fireEvent.click(noteButtons[0]);
    expect(onViewNote).toHaveBeenCalledWith(visits[0]);
  });

  it("announces a historical-note fetch and marks the visit-history region busy until it completes", () => {
    const { rerender } = render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        canViewNotes
        openingNoteId={visits[0].id}
        onViewNote={vi.fn()}
      />
    );

    const historyRegion = screen.getByRole("region", { name: "OPD visit history" });
    expect(historyRegion).toHaveAttribute("aria-busy", "true");
    expect(within(historyRegion).getByText("Loading previous encounter note…")).toHaveAttribute("aria-live", "polite");
    const loadingNoteButton = within(historyRegion).getByRole("button", { name: /Loading encounter note from/ });
    expect(loadingNoteButton).toBeDisabled();
    expect(loadingNoteButton).toHaveTextContent("Loading note…");

    rerender(
      <PatientHistoryTimeline
        items={visits}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        canViewNotes
        openingNoteId={null}
        onViewNote={vi.fn()}
      />
    );

    expect(historyRegion).toHaveAttribute("aria-busy", "false");
    expect(within(historyRegion).queryByText("Loading previous encounter note…")).not.toBeInTheDocument();
  });

  it("does not offer a duplicate historical-note action for the encounter already open in the workspace", () => {
    render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        canViewNotes
        currentEncounterId={visits[0].id}
        onViewNote={vi.fn()}
      />
    );

    expect(screen.queryByRole("button", { name: /View encounter note from/ })).not.toBeInTheDocument();
  });

  it("does not show historical note actions when the chart permission gate is absent", () => {
    render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={2}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        canViewNotes={false}
      />
    );

    expect(screen.queryByRole("button", { name: /View encounter note from/ })).not.toBeInTheDocument();
  });

  it("shows a non-blocking error while preserving loaded visit summaries", () => {
    render(
      <PatientHistoryTimeline
        items={visits}
        totalCount={3}
        loading={false}
        loadingMore={false}
        error="History could not be refreshed."
        onLoadMore={vi.fn()}
      />
    );

    expect(screen.getByRole("alert")).toHaveTextContent("History could not be refreshed.");
    expect(screen.getAllByText("Medicine")).toHaveLength(2);
  });
  it("formats visit timestamps in the selected hospital timezone across midnight", () => {
    render(
      <PatientHistoryTimeline
        items={[{ ...visits[0], startedAtUtc: "2026-12-04T20:00:00Z", signedAtUtc: "2026-12-04T20:05:00Z" }]}
        totalCount={1}
        loading={false}
        loadingMore={false}
        error=""
        onLoadMore={vi.fn()}
        timeZoneId="Asia/Kolkata"
      />
    );

    expect(screen.getAllByText(/5 Dec 2026/).length).toBeGreaterThanOrEqual(2);
  });

});
