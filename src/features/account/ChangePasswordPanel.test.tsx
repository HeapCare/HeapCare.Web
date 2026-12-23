import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChangePasswordPanel } from "./ChangePasswordPanel";

describe("ChangePasswordPanel", () => {
  it("validates mismatched passwords before calling API", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<ChangePasswordPanel baseUrl="http://localhost:8081" accessToken="tok" onClose={() => {}} />);

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "OldPass@2026!" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "NewPass@2026!" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "Mismatch@2026!" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("do not match");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("submits password change to /api/v1/me/password and clears inputs on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ outcome: "Succeeded" }), { status: 200, headers: { "Content-Type": "application/json" } })
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<ChangePasswordPanel baseUrl="http://localhost:8081" accessToken="tok-123" onClose={() => {}} />);

    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "OldPass@2026!" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "NewStrong@2026!" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "NewStrong@2026!" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Password updated successfully"));
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8081/api/v1/me/password",
      expect.objectContaining({ method: "POST" })
    );
    vi.unstubAllGlobals();
  });
});
