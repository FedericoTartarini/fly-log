import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SEMVER_RE = /^\d+\.\d+\.\d+$/;

export const updateAndroidGradle = (content, versionName, versionCode) => {
  const withCode = content.replace(
    /\bversionCode\s+\d+/,
    `versionCode ${versionCode}`,
  );
  const withName = withCode.replace(
    /\bversionName\s+"[^"]*"/,
    `versionName "${versionName}"`,
  );
  if (withCode === content && !content.includes(`versionCode ${versionCode}`)) {
    throw new Error("Could not find versionCode in android/app/build.gradle");
  }
  if (
    withName === withCode &&
    !withCode.includes(`versionName "${versionName}"`)
  ) {
    throw new Error("Could not find versionName in android/app/build.gradle");
  }
  return withName;
};

export const updateIosPbxproj = (content, marketingVersion, buildNumber) => {
  if (!/CURRENT_PROJECT_VERSION\s*=/.test(content)) {
    throw new Error("Could not find CURRENT_PROJECT_VERSION in project.pbxproj");
  }
  if (!/MARKETING_VERSION\s*=/.test(content)) {
    throw new Error("Could not find MARKETING_VERSION in project.pbxproj");
  }
  return content
    .replace(
      /CURRENT_PROJECT_VERSION\s*=\s*[^;]+;/g,
      `CURRENT_PROJECT_VERSION = ${buildNumber};`,
    )
    .replace(
      /MARKETING_VERSION\s*=\s*[^;]+;/g,
      `MARKETING_VERSION = ${marketingVersion};`,
    );
};

export const parseArgs = (argv) => {
  const parsed = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--version" && argv[i + 1]) {
      parsed.version = argv[++i];
    } else if (arg === "--build" && argv[i + 1]) {
      parsed.build = argv[++i];
    }
  }
  return parsed;
};

const run = async () => {
  const rootDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
  );
  const pkgPath = path.join(rootDir, "package.json");
  const pkg = JSON.parse(await readFile(pkgPath, "utf8"));

  const args = parseArgs(process.argv.slice(2));
  const rawVersion = (args.version || process.env.MOBILE_VERSION || pkg.version || "")
    .replace(/^mobile-v/, "")
    .replace(/^v/, "")
    .trim();

  if (!SEMVER_RE.test(rawVersion)) {
    throw new Error(
      `Invalid mobile version "${rawVersion}". Expected MAJOR.MINOR.PATCH (e.g. 0.1.0).`,
    );
  }

  const rawBuild = args.build || process.env.BUILD_NUMBER || "1";
  const buildNumber = Number.parseInt(String(rawBuild), 10);
  if (!Number.isInteger(buildNumber) || buildNumber < 1) {
    throw new Error(
      `Invalid build number "${rawBuild}". Expected a positive integer.`,
    );
  }

  const gradlePath = path.join(rootDir, "android/app/build.gradle");
  const gradleRaw = await readFile(gradlePath, "utf8");
  const gradleNext = updateAndroidGradle(gradleRaw, rawVersion, buildNumber);
  await writeFile(gradlePath, gradleNext, "utf8");

  const pbxprojPath = path.join(
    rootDir,
    "ios/App/App.xcodeproj/project.pbxproj",
  );
  const pbxprojRaw = await readFile(pbxprojPath, "utf8");
  const pbxprojNext = updateIosPbxproj(pbxprojRaw, rawVersion, buildNumber);
  await writeFile(pbxprojPath, pbxprojNext, "utf8");

  console.log(
    `Synced mobile versions -> version=${rawVersion}, build=${buildNumber}`,
  );
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
