import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { acceptTenantInvitation } from "../../api/heapcare";
import { userManager } from "../../auth/oidc";
import { InvitationAcceptance } from "./InvitationAcceptance";

vi.mock("../../api/heapcare", () => ({
  ApiError: class ApiError extends Error {
    constructor(readonly status: number, message = "Invitation request failed.") {
      super(message);
    }
  },
  acceptTenantInvitation: vi.fn()
}));

vi.mock("../../auth/oidc", () => ({
  isAuthenticationConfigured: true,
  userManager: {
    getUser: vi.fn(),
    removeUser: vi.fn().mockResolvedValue(undefined),
    signinRedirect: vi.fn()
  }
}));

const accepted = {
  invitationId: "invitation-1",
  tenantId: "tenant-1",
  membershipId: "membership-1",
  membershipCreated: true,
  assignedRoles: ["TenantAdmin"],
  acceptedAtUtc: "2026-12-17T08:00:00Z"
};

const verifiedUser = {
  access_token: "oidc-access-token",
  profile: {
    email: "first.admin@example.test",
    email_verified: true
  }
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/accept-invitation"]}>
      <InvitationAcceptance />
    </MemoryRouter>
  );
}

describe("InvitationAcceptance", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(userManager!.getUser).mockResolvedValue(verifiedUser as never);
    vi.mocked(acceptTenantInvitation).mockResolvedValue(accepted);
  });

  it("asks the unauthenticated invitee to sign in and preserves the safe return route", async () => {
    vi.mocked(userManager!.getUser).mockResolvedValue(null);
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Sign in with invited identity" }));

    await waitFor(() => expect(userManager!.signinRedirect).toHaveBeenCalledWith({
      state: { returnTo: "/accept-invitation" }
    }));
  });

  it("lets a signed-in user switch to the invited identity", async () => {
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Use a different sign-in identity" }));

    await waitFor(() => expect(userManager!.removeUser).toHaveBeenCalledOnce());
    await waitFor(() => expect(userManager!.signinRedirect).toHaveBeenCalledWith({
      state: { returnTo: "/accept-invitation" },
      extraQueryParams: { prompt: "login" }
    }));
  });

  it("accepts an invitation only with the signed-in verified email identity", async () => {
    renderPage();

    expect(await screen.findByLabelText("Signed-in identity email")).toHaveValue("first.admin@example.test");
    fireEvent.change(screen.getByLabelText("One-time invitation secret"), {
      target: { value: "single-use-secret-value" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));

    await waitFor(() => expect(acceptTenantInvitation).toHaveBeenCalledWith(
      expect.any(String),
      "oidc-access-token",
      "single-use-secret-value"
    ));
    expect(await screen.findByRole("heading", { name: "Invitation accepted" })).toBeInTheDocument();
    expect(screen.getByText("TenantAdmin")).toBeInTheDocument();
    expect(screen.queryByLabelText("One-time invitation secret")).not.toBeInTheDocument();
  });

  it("blocks acceptance when the identity provider has not verified the email address", async () => {
    vi.mocked(userManager!.getUser).mockResolvedValue({
      ...verifiedUser,
      profile: { ...verifiedUser.profile, email_verified: false }
    } as never);
    renderPage();

    expect(await screen.findByText(/does not have a verified email claim/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("One-time invitation secret"), {
      target: { value: "single-use-secret-value" }
    });
    expect(screen.getByRole("button", { name: "Accept invitation" })).toBeDisabled();
    expect(acceptTenantInvitation).not.toHaveBeenCalled();
  });

  it("does not submit an invitation secret in the URL", async () => {
    renderPage();
    const secret = await screen.findByLabelText("One-time invitation secret");
    fireEvent.change(secret, { target: { value: "do-not-put-me-in-the-url" } });

    expect(window.location.href).not.toContain("do-not-put-me-in-the-url");
    expect(window.sessionStorage.length).toBe(0);
    expect(window.localStorage.length).toBe(0);
  });
});
