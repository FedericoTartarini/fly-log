import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MantineProvider } from "@mantine/core";
import Privacy from "./Privacy";

describe("Privacy page", () => {
  it("renders the privacy policy headings and account deletion instructions", () => {
    render(
      <MantineProvider>
        <Privacy />
      </MantineProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: /privacy policy/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: /deleting your account and data/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /github\.com\/FedericoTartarini/i }),
    ).toBeInTheDocument();
  });
});
