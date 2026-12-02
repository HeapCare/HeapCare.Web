import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { OpdEncounter } from "../../api/heapcare";
import { HistoricalEncounterNote } from "./HistoricalEncounterNote";

const encounter: OpdEncounter = {
  id: "previous-encounter",
  hospitalId: "hospital-a",
  departmentId: "department-a",
  patientId: "synthetic-patient",
  queueEntryId: "previous-queue-entry",
  status: "Signed",
  chiefComplaint: "Synthetic historical complaint",
  history: "Synthetic historical history",
  examination: "Synthetic historical examination",
  assessment: "Synthetic historical assessment",
  plan: "Synthetic historical plan",
  createdByIssuer: "https://identity.example.test/realms/heapcare",
  createdBySubject: "private-author-subject",
  startedAtUtc: "2026-11-20T09:00:00Z",
  signedByIssuer: "https://identity.example.test/realms/heapcare",
  signedBySubject: "private-signer-subject",
  signedAtUtc: "2026-11-20T09:20:00Z",
  closedAtUtc: "2026-11-20T09:25:00Z",
  cancellationReason: null,
  amendments: [{
    id: "amendment-a",
    reason: "Corrected transcription",
    content: "Synthetic append-only amendment content",
    authorIssuer: "https://identity.example.test/realms/heapcare",
    authorSubject: "private-amendment-author",
    createdAtUtc: "2026-11-20T09:30:00Z"
  }]
};

describe("HistoricalEncounterNote", () => {
  it("renders historical content and amendments as a read-only record without exposing author identity keys", () => {
    render(<HistoricalEncounterNote encounter={encounter} onClose={vi.fn()} />);

    expect(screen.getByRole("heading", { name: "Previous signed encounter note" })).toBeInTheDocument();
    expect(screen.getByText("Synthetic historical complaint")).toBeInTheDocument();
    expect(screen.getByText("Synthetic historical assessment")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Append-only amendments" })).toBeInTheDocument();
    expect(screen.getByText("Corrected transcription")).toBeInTheDocument();
    expect(screen.getByText("Synthetic append-only amendment content")).toBeInTheDocument();
    expect(screen.queryByText(/private-author-subject|private-signer-subject|private-amendment-author/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save|sign|amend/i })).not.toBeInTheDocument();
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
});
