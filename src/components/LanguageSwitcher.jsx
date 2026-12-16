import React, { useId } from "react";
import { Combobox, InputBase, useCombobox } from "@mantine/core";
import { useTranslation } from "react-i18next";

const LANGUAGE_OPTIONS = [
  { value: "en", label: "English" },
  { value: "it", label: "Italiano" },
];

const normalizeLanguage = (i18n) => {
  const current = i18n.resolvedLanguage || i18n.language;
  if (!current) {
    return LANGUAGE_OPTIONS[0].value;
  }

  const fallback = current.split("-")[0];
  const match = LANGUAGE_OPTIONS.find(
    ({ value }) => value === current || value === fallback,
  );

  return match ? match.value : LANGUAGE_OPTIONS[0].value;
};

// Uses a button-backed Combobox instead of Mantine's <Select> (<input>) so
// tapping it inside the mobile bottom Drawer never triggers iOS WKWebView's
// text-input focus scroll or scrollIntoView viewport jump.
const LanguageSwitcher = () => {
  const { i18n, t } = useTranslation();
  const labelId = useId();
  const combobox = useCombobox();

  const value = normalizeLanguage(i18n);
  const selected =
    LANGUAGE_OPTIONS.find((option) => option.value === value) ??
    LANGUAGE_OPTIONS[0];

  const handleChange = (val) => {
    if (!val) return;
    i18n.changeLanguage(val);
    try {
      window.localStorage.setItem("i18nextLng", val);
    } catch {
      // ignore
    }
    combobox.closeDropdown();
  };

  return (
    <Combobox
      store={combobox}
      withinPortal={false}
      position="top-start"
      middlewares={{ flip: true, shift: false }}
      onOptionSubmit={handleChange}
    >
      <Combobox.Target targetType="button">
        <InputBase
          id={labelId}
          component="button"
          type="button"
          label={t("language")}
          size="md"
          pointer
          aria-expanded={combobox.dropdownOpened}
          rightSection={<Combobox.Chevron />}
          rightSectionPointerEvents="none"
          onClick={() => combobox.toggleDropdown()}
          styles={{
            label: { fontWeight: 600 },
            input: {
              minHeight: 44,
              display: "flex",
              alignItems: "center",
              textAlign: "left",
            },
          }}
          data-cy="language-select"
        >
          {selected.label}
        </InputBase>
      </Combobox.Target>

      <Combobox.Dropdown style={{ zIndex: 10_000 }}>
        <Combobox.Options>
          {LANGUAGE_OPTIONS.map((option) => {
            const checked = option.value === value;
            return (
              <Combobox.Option value={option.value} key={option.value}>
                <div
                  data-cy={`language-option-${option.value}`}
                  style={{ display: "flex", alignItems: "center", padding: 4 }}
                >
                  {option.label}
                  {checked && (
                    <span
                      style={{
                        marginLeft: "auto",
                        color: "#2ecc40",
                        fontWeight: 700,
                      }}
                    >
                      &#10003;
                    </span>
                  )}
                </div>
              </Combobox.Option>
            );
          })}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  );
};

export default LanguageSwitcher;
