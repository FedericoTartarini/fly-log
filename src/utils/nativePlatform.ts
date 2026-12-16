import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

const DEFAULT_NATIVE_API_BASE_URL = "https://fly-log.netlify.app";

const readEnv = (key: string): string => {
  // @ts-expect-error - Vite injects import.meta.env at build time
  if (typeof import.meta !== "undefined" && import.meta.env?.[key]) {
    // @ts-expect-error - Vite injects import.meta.env at build time
    return String(import.meta.env[key]);
  }
  if (typeof process !== "undefined" && process.env?.[key]) {
    return String(process.env[key]);
  }
  return "";
};

export const isNativePlatform = (): boolean => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
};

export const getNativePlatform = (): "ios" | "android" | "web" => {
  try {
    const platform = Capacitor.getPlatform();
    if (platform === "ios" || platform === "android") return platform;
    return "web";
  } catch {
    return "web";
  }
};

/**
 * Base URL for Netlify Functions and other server endpoints.
 * On web, returns "" so calls stay same-origin relative.
 * Inside a Capacitor native shell, relative requests hit capacitor://localhost
 * or https://localhost, so we target the deployed backend unless overridden
 * via VITE_API_BASE_URL.
 */
export const getApiBaseUrl = (): string => {
  const configured = readEnv("VITE_API_BASE_URL").trim().replace(/\/+$/, "");
  if (configured) return configured;
  return isNativePlatform() ? DEFAULT_NATIVE_API_BASE_URL : "";
};

export const syncStatusBarTheme = async (
  scheme: "light" | "dark",
): Promise<void> => {
  if (!isNativePlatform()) return;
  try {
    // StatusBar Style.Dark uses light text/icons (for dark backgrounds);
    // Style.Light uses dark text/icons (for light backgrounds).
    await StatusBar.setStyle({
      style: scheme === "dark" ? Style.Dark : Style.Light,
    });
  } catch {
    // StatusBar plugin may not be available in all test/runtime environments.
  }
};

export const triggerLightHaptic = async (): Promise<void> => {
  if (!isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Ignore when haptics are unavailable.
  }
};

/**
 * Wires up native-only shell behavior (status bar theme sync, splash screen
 * dismissal, and Android back-button routing). Safe to call in browser/SSR;
 * returns a cleanup callback.
 */
export const initNativeApp = (
  onBackButton?: (canGoBack: boolean) => boolean,
): (() => void) => {
  if (!isNativePlatform() || typeof document === "undefined") {
    return () => {};
  }

  document.documentElement.classList.add("fl-native");

  const readScheme = (): "light" | "dark" =>
    document.documentElement.getAttribute("data-mantine-color-scheme") ===
    "dark"
      ? "dark"
      : "light";

  void syncStatusBarTheme(readScheme());

  const observer = new MutationObserver(() => {
    void syncStatusBarTheme(readScheme());
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-mantine-color-scheme"],
  });

  void SplashScreen.hide().catch(() => {});

  let backListenerHandle: { remove: () => Promise<void> } | null = null;
  void CapApp.addListener("backButton", ({ canGoBack }) => {
    if (onBackButton?.(canGoBack)) {
      return;
    }
    if (canGoBack) {
      window.history.back();
    } else {
      void CapApp.exitApp();
    }
  })
    .then((handle) => {
      backListenerHandle = handle;
    })
    .catch(() => {});

  return () => {
    document.documentElement.classList.remove("fl-native");
    observer.disconnect();
    void backListenerHandle?.remove();
  };
};
