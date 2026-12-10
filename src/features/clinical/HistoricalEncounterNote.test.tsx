import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OpdEncounterHistoryNote } from "../../api/heapcare";
import { HistoricalEncounterNote } from "./HistoricalEncounterNote";

const encounter: OpdEncounterHistoryNote = {
  id: "previous-encounter",
  hospitalId: "hospital-a",
  departmentId: "department-a",
  status: "Signed",
  chiefComplaint: "Synthetic historical complaint",
  history: "Synthetic historical history",
  examination: "Synthetic historical examination",
  assessment: "Synthetic historical assessment",
  plan: "Synthetic historical plan",
  startedAtUtc: "2026-11-20T09:00:00Z",
  signedAtUtc: "2026-11-20T09:20:00Z",
  closedAtUtc: "2026-11-20T09:25:00Z",
  amendments: [{
    id: "amendment-a",
    reason: "Corrected transcription",
    content: "Synthetic append-only amendment content",
    createdAtUtc: "2026-11-20T09:30:00Z"
  }]
};

describe("HistoricalEncounterNote", () => {
  it("renders historical content and amendments as a read-only record without exposing author identity keys", () => {
    render(<HistoricalEncounterNote encounter={encounter} onClose={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Previous encounter note" })).toBeInTheDocument();
    expect(screen.getByLabelText("Encounter status: Signed")).toHaveTextContent("Signed");
    expect(screen.getByText("Synthetic historical complaint")).toBeInTheDocument();
    expect(screen.getByText("Synthetic historical assessment")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Append-only amendments" })).toBeInTheDocument();
    expect(screen.getByText("Corrected transcription")).toBeInTheDocument();
    expect(screen.getByText("Synthetic append-only amendment content")).toBeInTheDocument();
    expect(screen.queryByText(/private-author-subject|private-signer-subject|private-amendment-author/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|sign|amend/i })).not.toBeInTheDocument();
  });

  it("shows a Closed historical note as Closed rather than calling it signed", () => {
    render(
      <HistoricalEncounterNote
        encounter={{ ...encounter, status: "Closed" }}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: "Previous encounter note" })).toBeInTheDocument();
    expect(screen.getByLabelText("Encounter status: Closed")).toHaveTextContent("Closed");
    expect(screen.queryByRole("heading", { name: "Previous signed encounter note" })).not.toBeInTheDocument();
  });

  it("announces fields that were not recorded and closes the historical view", () => {
    const onClose = vi.fn();
    render(
      <HistoricalEncounterNote
        encounter={{ ...encounter, chiefComplaint: null, history: null, amendments: [] }}
        onClose={onClose}
      />
    );

    expect(screen.getAllByText("Not recorded")).toHaveLength(2);
    expect(screen.queryByRole("heading", { name: "Append-only amendments" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close historical note" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("formats historical encounter and amendment timestamps in the selected hospital timezone", () => {
    render(
      <HistoricalEncounterNote
        encounter={{
          ...encounter,
          startedAtUtc: "2026-12-04T20:00:00Z",
          signedAtUtc: "2026-12-04T20:05:00Z",
          closedAtUtc: "2026-12-04T20:10:00Z",
          amendments: [{
            id: "amendment-timezone",
            reason: "Synthetic timezone check",
            content: "Synthetic amendment",
            createdAtUtc: "2026-12-04T20:15:00Z"
          }]
        }}
        onClose={vi.fn()}
        timeZoneId="Asia/Kolkata"
      />
    );

    expect(screen.getByText(/Started 5 Dec 2026/)).toBeInTheDocument();
    expect(screen.getAllByText(/5 Dec 2026/).length).toBeGreaterThanOrEqual(2);
  });

});
