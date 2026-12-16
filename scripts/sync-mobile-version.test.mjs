import { describe, expect, it } from "vitest";
import {
  parseArgs,
  updateAndroidGradle,
  updateIosPbxproj,
} from "./sync-mobile-version.mjs";

describe("sync-mobile-version", () => {
  it("updates versionCode and versionName in Android build.gradle", () => {
    const sample = `
android {
    defaultConfig {
        applicationId "app.flylog.mobile"
        versionCode 1
        versionName "1.0"
    }
}`;
    const updated = updateAndroidGradle(sample, "0.2.3", 42);
    expect(updated).toContain("versionCode 42");
    expect(updated).toContain('versionName "0.2.3"');
  });

  it("updates all MARKETING_VERSION and CURRENT_PROJECT_VERSION entries in pbxproj", () => {
    const sample = `
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tMARKETING_VERSION = 1.0;
\t\t\t\tCURRENT_PROJECT_VERSION = 1;
\t\t\t\tMARKETING_VERSION = 1.0;`;
    const updated = updateIosPbxproj(sample, "0.2.3", 42);
    expect(updated.match(/CURRENT_PROJECT_VERSION = 42;/g)).toHaveLength(2);
    expect(updated.match(/MARKETING_VERSION = 0\.2\.3;/g)).toHaveLength(2);
  });

  it("parses --version and --build CLI flags", () => {
    expect(parseArgs(["--version", "1.2.3", "--build", "15"])).toEqual({
      version: "1.2.3",
      build: "15",
    });
  });
});
