import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MantineProvider } from "@mantine/core";
import { MemoryRouter } from "react-router-dom";
import AccountMenu from "./AccountMenu";

const authMocks = vi.hoisted(() => ({
  user: {
    uid: "u-1",
    displayName: "Ada Lovelace",
    email: "ada@example.com",
    providerData: [{ providerId: "password" }],
  },
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
}));

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => authMocks,
}));

const renderMenu = (isPhone = true) =>
  render(
    <MantineProvider env="test">
      <MemoryRouter>
        <AccountMenu isPhone={isPhone} />
      </MemoryRouter>
    </MantineProvider>,
  );

describe("AccountMenu", () => {
  beforeEach(() => {
    authMocks.signOut.mockReset();
    authMocks.deleteAccount.mockReset();
    authMocks.deleteAccount.mockResolvedValue(undefined);
    authMocks.user = {
      uid: "u-1",
      displayName: "Ada Lovelace",
      email: "ada@example.com",
      providerData: [{ providerId: "password" }],
    };
  });

  it("includes a Privacy Policy link and deletes a password account after confirmation", async () => {
    const user = userEvent.setup();
    renderMenu(true);

    await user.click(screen.getByRole("button", { name: /account menu/i }));

    expect(
      await screen.findByRole("link", { name: /privacy policy/i }),
    ).toHaveAttribute("href", "/privacy");

    await user.click(
      await screen.findByRole("button", { name: /delete account/i }),
    );

    const passwordInput = await screen.findByLabelText(/confirm your password/i);
    await user.type(passwordInput, "secret123");
    await user.click(
      screen.getByRole("button", { name: /delete permanently/i }),
    );

    expect(authMocks.deleteAccount).toHaveBeenCalledWith("secret123");
  });

  it("surfaces a re-authentication hint when Firebase rejects with auth/requires-recent-login", async () => {
    const user = userEvent.setup();
    authMocks.user = {
      uid: "u-2",
      displayName: "Grace Hopper",
      email: "grace@example.com",
      providerData: [{ providerId: "google.com" }],
    };
    const reauthErr = new Error("auth/requires-recent-login: Reauth required");
    reauthErr.code = "auth/requires-recent-login";
    authMocks.deleteAccount.mockRejectedValue(reauthErr);

    renderMenu(true);

    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(
      await screen.findByRole("button", { name: /delete account/i }),
    );
    await user.click(
      await screen.findByRole("button", { name: /delete permanently/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /sign out and sign back in/i,
    );
  });

  it("shows a wrong-password error when password re-authentication fails", async () => {
    const user = userEvent.setup();
    const badPwErr = new Error("auth/invalid-credential: Invalid credential");
    badPwErr.code = "auth/invalid-credential";
    authMocks.deleteAccount.mockRejectedValue(badPwErr);

    renderMenu(true);

    await user.click(screen.getByRole("button", { name: /account menu/i }));
    await user.click(
      await screen.findByRole("button", { name: /delete account/i }),
    );
    await user.type(
      await screen.findByLabelText(/confirm your password/i),
      "wrongpw",
    );
    await user.click(
      screen.getByRole("button", { name: /delete permanently/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /incorrect password/i,
    );
  });
});
