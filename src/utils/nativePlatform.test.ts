import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const capacitorMocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(() => false),
  getPlatform: vi.fn(() => "web"),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: capacitorMocks,
}));

import {
  getApiBaseUrl,
  getNativePlatform,
  isNativePlatform,
} from "./nativePlatform";

describe("nativePlatform", () => {
  const originalBaseUrl = process.env.VITE_API_BASE_URL;

  beforeEach(() => {
    delete process.env.VITE_API_BASE_URL;
    capacitorMocks.isNativePlatform.mockReturnValue(false);
    capacitorMocks.getPlatform.mockReturnValue("web");
  });

  afterEach(() => {
    if (originalBaseUrl === undefined) {
      delete process.env.VITE_API_BASE_URL;
    } else {
      process.env.VITE_API_BASE_URL = originalBaseUrl;
    }
  });

  it("returns relative API base URL on web", () => {
    expect(isNativePlatform()).toBe(false);
    expect(getNativePlatform()).toBe("web");
    expect(getApiBaseUrl()).toBe("");
  });

  it("returns deployed HTTPS origin on native platforms by default", () => {
    capacitorMocks.isNativePlatform.mockReturnValue(true);
    capacitorMocks.getPlatform.mockReturnValue("ios");

    expect(isNativePlatform()).toBe(true);
    expect(getNativePlatform()).toBe("ios");
    expect(getApiBaseUrl()).toBe("https://fly-log.netlify.app");
  });

  it("honors VITE_API_BASE_URL and strips trailing slashes", () => {
    process.env.VITE_API_BASE_URL = "https://staging.fly-log.example///";
    expect(getApiBaseUrl()).toBe("https://staging.fly-log.example");
  });
});
