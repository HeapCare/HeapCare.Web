import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NursingMarWorkspace } from "./NursingMarWorkspace";

describe("NursingMarWorkspace", () => {
  it("loads active census & workspace and gates MAR submit until identity is confirmed", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/nursing/census")) {
        return new Response(JSON.stringify({
          items: [{
            admissionId: "adm-1111",
            patientId: "pat-2222",
            departmentId: "dept-1",
            wardId: "ward-1",
            roomId: "room-1",
            bedId: "bed-1",
            admittedAtUtc: "2026-12-22T06:00:00Z"
          }]
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({
        hospitalId: "hosp-1",
        admissionId: "adm-1111",
        patientId: "pat-2222",
        assessments: [],
        carePlans: [],
        tasks: [],
        flowsheets: [],
        handovers: [],
        marEntries: []
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <NursingMarWorkspace
        baseUrl="https://api.example.test"
        accessToken="tok"
        tenantId="ten-1"
        hospitalId="hosp-1"
        permissions={["nursing.care.read", "nursing.care.manage", "nursing.mar.manage"]}
      />
    );

    await waitFor(() => expect(screen.getByRole("heading", { name: /Bedside MAR/i })).toBeInTheDocument());
    const marBtn = screen.getByRole("button", { name: /Record MAR dose/i });
    expect(marBtn).toBeDisabled();
    expect(screen.getByLabelText(/Confirm patient identity before administration/i)).toBeInTheDocument();
  });
});
