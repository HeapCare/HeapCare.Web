import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { exportAuditEventsCsv, listAuditEvents } from "../../api/heapcare";
import { AuditEventWorkspace } from "./AuditEventWorkspace";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error { constructor(readonly status: number) { super("API " + status); } },
  listAuditEvents: vi.fn(),
  exportAuditEventsCsv: vi.fn()
}));

const list = vi.mocked(listAuditEvents);
const exportCsv = vi.mocked(exportAuditEventsCsv);

const props = {
  baseUrl: "https://api.example.test",
  accessToken: "token",
  tenantId: "tenant-1",
  canRead: true,
  isActive: true
};

const event = {
  id: "event-1",
  tenantId: "tenant-1",
  requestedTenantId: "tenant-1",
  actorIssuer: "https://identity.example.test",
  actorSubject: "synthetic-user-1",
  action: "CreateHospital",
  resourceType: "Hospital",
  resourceId: "f2b8b5de-2b5a-4b85-9f4e-1a75c11da1a2",
  httpMethod: "POST",
  routeTemplate: "/api/v1/hospitals",
  outcome: "Success",
  statusCode: 201,
  correlationId: "correlation-123",
  occurredAtUtc: "2026-12-20T10:00:00.000Z"
};

describe("tenant audit event workspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    list.mockResolvedValue({
      items: [event],
      page: 1,
      pageSize: 50,
      totalCount: 1,
      totalPages: 1
    });
    exportCsv.mockResolvedValue(new Blob(["ActorSubject,Action\nsynthetic-user-1,CreateHospital\n"], { type: "text/csv" }));
  });

  it("queries only through the selected tenant header and renders metadata without resource identifiers", async () => {
    render(<AuditEventWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Search audit events" }));

    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    const [baseUrl, token, tenantId, query] = list.mock.calls[0];
    expect(baseUrl).toBe(props.baseUrl);
    expect(token).toBe(props.accessToken);
    expect(tenantId).toBe("tenant-1");
    expect(query.page).toBe(1);
    expect(query.pageSize).toBe(50);
    expect(Date.parse(query.fromUtc)).toBeLessThan(Date.parse(query.toUtc));
    expect(await screen.findByText("CreateHospital")).toBeInTheDocument();
    expect(screen.getByText("synthetic-user-1")).toBeInTheDocument();
    expect(screen.getByText("Hospital")).toBeInTheDocument();
    expect(screen.getByText("Success · 201")).toBeInTheDocument();
    expect(screen.getByText("correlation-123")).toBeInTheDocument();
    expect(screen.queryByText(event.resourceId)).not.toBeInTheDocument();
    expect(screen.queryByText(event.routeTemplate)).not.toBeInTheDocument();
  });

  it("supports action and resource filters without exposing request bodies or route parameters", async () => {
    render(<AuditEventWorkspace {...props} />);
    fireEvent.change(screen.getByLabelText("Action (optional)"), { target: { value: " CreateHospital " } });
    fireEvent.change(screen.getByLabelText("Resource type (optional)"), { target: { value: " Hospital " } });
    fireEvent.click(screen.getByRole("button", { name: "Search audit events" }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
    expect(list.mock.calls[0][3]).toEqual(expect.objectContaining({
      action: "CreateHospital",
      resourceType: "Hospital",
      page: 1,
      pageSize: 50
    }));
  });

  it("rejects ranges longer than 90 days without calling the API", async () => {
    render(<AuditEventWorkspace {...props} />);
    fireEvent.change(screen.getByLabelText("From (local time)"), { target: { value: "2025-01-01T00:00" } });
    fireEvent.change(screen.getByLabelText("To (local time)"), { target: { value: "2026-12-20T00:00" } });
    const button = screen.getByRole("button", { name: "Search audit events" });
    expect(button).toBeDisabled();
    expect(list).not.toHaveBeenCalled();
  });

  it("requires an export range of 31 days or less and reports the restriction", async () => {
    render(<AuditEventWorkspace {...props} />);
    fireEvent.change(screen.getByLabelText("From (local time)"), { target: { value: "2026-11-01T00:00" } });
    fireEvent.change(screen.getByLabelText("To (local time)"), { target: { value: "2026-12-20T00:00" } });
    expect(await screen.findByText(/CSV export requires 31 days or less/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export CSV" })).toBeDisabled();
  });

  it("clears audit rows and invalidates the workspace when it becomes inactive", async () => {
    const { rerender } = render(<AuditEventWorkspace {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Search audit events" }));
    expect(await screen.findByText("CreateHospital")).toBeInTheDocument();

    rerender(<AuditEventWorkspace {...props} isActive={false} />);

    await waitFor(() => {
      expect(screen.queryByText("CreateHospital")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Choose a date range and load audit events for the selected tenant.")).toBeInTheDocument();
  });

  it("shows an empty result state only after a successful search", async () => {
    list.mockResolvedValue({ items: [], page: 1, pageSize: 50, totalCount: 0, totalPages: 0 });
    render(<AuditEventWorkspace {...props} />);
    expect(screen.getByText("Choose a date range and load audit events for the selected tenant.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Search audit events" }));
    expect(await screen.findByText("No audit events match the selected range and filters.")).toBeInTheDocument();
  });

  it("does not render when the parent capability gate is false", () => {
    const { container } = render(<AuditEventWorkspace {...props} canRead={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});
