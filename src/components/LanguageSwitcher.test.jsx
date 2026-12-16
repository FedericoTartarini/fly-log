import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { MantineProvider } from "@mantine/core";
import LanguageSwitcher from "./LanguageSwitcher";
import i18n from "../i18n";

describe("LanguageSwitcher", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("renders a button target (not a text input) and switches languages", async () => {
    const user = userEvent.setup();
    render(
      <MantineProvider>
        <LanguageSwitcher />
      </MantineProvider>,
    );

    const trigger = screen.getByRole("button", { name: /language/i });
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger).toHaveTextContent("English");
    expect(document.querySelector('input[data-cy="language-select"]')).toBeNull();

    await user.click(trigger);

    const italianOption = await screen.findByText("Italiano");
    expect(screen.getAllByText("English").length).toBeGreaterThanOrEqual(2);

    await user.click(italianOption);
    expect(i18n.language).toBe("it");
  });
});
