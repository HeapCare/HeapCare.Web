import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import {
  activatePlatformTenant,
  closePlatformTenant,
  createPlatformTenant,
  createInitialTenantAdministratorInvitation,
  listPlatformTenants,
  suspendPlatformTenant
} from "../../api/heapcare";
import type { PlatformTenant, TenantInvitation } from "../../api/heapcare";
import { PlatformTenantManagement } from "./PlatformTenantManagement";

vi.mock("../../api/heapcare", () => ({
  activatePlatformTenant: vi.fn(),
  closePlatformTenant: vi.fn(),
  createPlatformTenant: vi.fn(),
  listPlatformTenants: vi.fn(),
  createInitialTenantAdministratorInvitation: vi.fn(),
  suspendPlatformTenant: vi.fn()
}));

const provisioning: PlatformTenant = {
  id: "tenant-1",
  name: "City Hospital Group",
  slug: "city-hospital-group",
  status: "Provisioning",
  createdAtUtc: "2026-11-26T00:00:00Z",
  updatedAtUtc: "2026-11-26T00:00:00Z"
};
const active: PlatformTenant = { ...provisioning, status: "Active" };
const suspended: PlatformTenant = { ...provisioning, status: "Suspended" };
const closed: PlatformTenant = { ...provisioning, status: "Closed" };
const initialAdminInvitation: TenantInvitation = {
  id: "invitation-1",
  invitedEmail: "first.admin@example.test",
  status: "Pending",
  expiresAtUtc: "2026-12-24T00:00:00Z",
  createdAtUtc: "2026-12-17T00:00:00Z",
  acceptedAtUtc: null,
  revokedAtUtc: null,
  reason: "PlatformOperator invited the first TenantAdmin through the single-use onboarding workflow.",
  roleAssignments: [{ roleCode: "TenantAdmin", effectiveFromUtc: "2026-12-17T00:00:00Z", effectiveUntilUtc: null, scopes: [{ scopeType: "Tenant", hospitalId: null, departmentId: null }] }],
  localSecret: null,
  deliveryStatus: "NotConfigured"
};
const page = (items: PlatformTenant[]) => ({
  items, page: 1, pageSize: 50, totalCount: items.length, totalPages: items.length ? 1 : 0
});
function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const props = {
  baseUrl: "https://api.example.test",
  accessToken: "platform-token",
  currentIssuer: "https://identity.example.test",
  onBusyChange: vi.fn()
};

describe("PlatformTenantManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listPlatformTenants).mockResolvedValue(page([provisioning]));
    vi.mocked(createPlatformTenant).mockResolvedValue(provisioning);
    vi.mocked(createInitialTenantAdministratorInvitation).mockResolvedValue(initialAdminInvitation);
    vi.mocked(activatePlatformTenant).mockResolvedValue(active);
    vi.mocked(suspendPlatformTenant).mockResolvedValue(suspended);
    vi.mocked(closePlatformTenant).mockResolvedValue(closed);
  });

  it("lists global tenants without requiring a tenant context", async () => {
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    expect(await screen.findByRole("heading", { name: "City Hospital Group" })).toBeInTheDocument();
    expect(listPlatformTenants).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", 1
    );
    expect(screen.getByText("Provisioning")).toBeInTheDocument();
  });

  it("creates a tenant in Provisioning state with a normalized slug", async () => {
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText("Tenant name *"), {
      target: { value: "North & West Hospital Group" }
    });
    expect(screen.getByLabelText("Tenant slug *")).toHaveValue("north-west-hospital-group");
    fireEvent.click(screen.getByRole("button", { name: "Create tenant" }));

    await waitFor(() => expect(createPlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "North & West Hospital Group", "north-west-hospital-group"
    ));
    expect(await screen.findByText(/Tenant created in Provisioning state/)).toBeInTheDocument();
  });

  it("bounds generated tenant slugs to the API's 63-character limit", () => {
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText("Tenant name *"), {
      target: { value: "A".repeat(80) }
    });
    expect((screen.getByLabelText("Tenant slug *") as HTMLInputElement).value).toHaveLength(63);
  });

  it("creates a single-use initial TenantAdmin invitation and keeps activation separate", async () => {
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText("Initial TenantAdmin email address"), {
      target: { value: "first.admin@example.test" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create TenantAdmin invitation" }));

    await waitFor(() => expect(createInitialTenantAdministratorInvitation).toHaveBeenCalledWith(
      "https://api.example.test",
      "platform-token",
      "tenant-1",
      expect.objectContaining({
        invitedEmail: "first.admin@example.test",
        expiresAtUtc: null,
        reason: expect.stringContaining("first TenantAdmin"),
        idempotencyKey: expect.stringMatching(/^tenant-1-/)
      })
    ));
    expect(activatePlatformTenant).not.toHaveBeenCalled();
    expect(await screen.findByText(/invitation created/i)).toBeInTheDocument();
    expect(screen.getByText(/No invitation email was sent/)).toBeInTheDocument();
    expect(screen.getAllByText(/tenant remains in Provisioning/i)).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Activate after administrator acceptance" }));
    await waitFor(() => expect(activatePlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "tenant-1"
    ));
    expect(await screen.findByText("Tenant activated after initial administrator acceptance.")).toBeInTheDocument();
  });

  it("shows the one-time development hand-off secret only when the API returns it", async () => {
    vi.mocked(createInitialTenantAdministratorInvitation).mockResolvedValue({
      ...initialAdminInvitation,
      localSecret: "one-time-development-secret",
      deliveryStatus: "DevelopmentHandOff"
    });
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.change(await screen.findByLabelText("Initial TenantAdmin email address"), {
      target: { value: "first.admin@example.test" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create TenantAdmin invitation" }));

    expect(await screen.findByLabelText("One-time development hand-off secret")).toHaveValue(
      "one-time-development-secret"
    );
    expect(activatePlatformTenant).not.toHaveBeenCalled();
  });

  it("requires explicit confirmation before suspending an active tenant", async () => {
    vi.mocked(listPlatformTenants).mockResolvedValue(page([active]));
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "Suspend tenant" }));
    expect(screen.getByRole("group", { name: /Tenant users will lose access until the tenant is reactivated/ })).toBeInTheDocument();
    expect(suspendPlatformTenant).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm suspension" }));
    await waitFor(() => expect(suspendPlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "tenant-1"
    ));
  });

  it("reactivates a suspended tenant and keeps closed tenants terminal", async () => {
    vi.mocked(listPlatformTenants).mockImplementation(async () =>
      page(vi.mocked(activatePlatformTenant).mock.calls.length > 0 ? [closed] : [suspended])
    );
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "Reactivate tenant" }));
    await waitFor(() => expect(activatePlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "tenant-1"
    ));

    expect(await screen.findByText("Closed tenants are terminal and cannot be reactivated.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reactivate tenant" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close tenant" })).not.toBeInTheDocument();
  });

  it("keeps the latest tenant page when a lifecycle action finishes after page navigation", async () => {
    const firstPage = { ...page([active]), totalCount: 51, totalPages: 2 };
    const secondPage = {
      ...page([{ ...active, id: "tenant-2", name: "Second Hospital Group", slug: "second-hospital-group" }]),
      page: 2,
      totalCount: 51,
      totalPages: 2
    };
    const suspension = deferred<PlatformTenant>();
    vi.mocked(listPlatformTenants)
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce(secondPage)
      .mockResolvedValueOnce(secondPage);
    vi.mocked(suspendPlatformTenant).mockReturnValue(suspension.promise);

    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "City Hospital Group" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Suspend tenant" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm suspension" }));
    await waitFor(() => expect(suspendPlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "tenant-1"
    ));

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(listPlatformTenants).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("heading", { name: "Second Hospital Group" })).toBeInTheDocument();

    await act(async () => {
      suspension.resolve(suspended);
      await suspension.promise;
    });

    await waitFor(() => expect(listPlatformTenants).toHaveBeenCalledTimes(3));
    expect(listPlatformTenants).toHaveBeenLastCalledWith(
      "https://api.example.test", "platform-token", 2
    );
    expect(await screen.findByRole("heading", { name: "Second Hospital Group" })).toBeInTheDocument();
  });

  it("requires explicit confirmation before permanently closing a tenant", async () => {
    vi.mocked(listPlatformTenants).mockResolvedValue(page([active]));
    render(<MemoryRouter><PlatformTenantManagement {...props} /></MemoryRouter>);

    fireEvent.click(await screen.findByRole("button", { name: "Close tenant" }));
    expect(screen.getByText(/This action is terminal and cannot be undone/)).toBeInTheDocument();
    expect(closePlatformTenant).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm close" }));
    await waitFor(() => expect(closePlatformTenant).toHaveBeenCalledWith(
      "https://api.example.test", "platform-token", "tenant-1"
    ));
  });
});
