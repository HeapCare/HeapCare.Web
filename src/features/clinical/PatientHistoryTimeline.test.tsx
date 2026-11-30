import { fireEvent, render, screen } from "@testing-library/react";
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
    expect(screen.getByText("Medicine")).toBeInTheDocument();
    expect(screen.getByText("Signed")).toBeInTheDocument();
    expect(screen.getByText("InProgress")).toBeInTheDocument();
    expect(screen.getByText("Amended")).toBeInTheDocument();
    expect(screen.getByText("Showing 2 of 2")).toBeInTheDocument();
    expect(screen.queryByText(/clinical note|assessment|prescription|patient name/i)).not.toBeInTheDocument();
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
    expect(screen.getByText("Medicine")).toBeInTheDocument();
  });
});
