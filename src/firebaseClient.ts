import { initializeApp } from "firebase/app";
import type { FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  getToken as getAppCheckTokenFromSdk,
} from "firebase/app-check";
import type { AppCheck } from "firebase/app-check";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  getAdditionalUserInfo,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  deleteUser,
  signOut as fbSignOut,
  onAuthStateChanged as fbOnAuthStateChanged,
} from "firebase/auth";
import type { Auth, User } from "firebase/auth";
import {
  initializeFirestore,
  connectFirestoreEmulator,
  persistentLocalCache,
  collection,
  addDoc,
  doc,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import type { Firestore } from "firebase/firestore";
import { parseToDate } from "./utils/dateUtils";
import {
  derivedFieldsForWrite,
  type FlightCore,
} from "./utils/flightEnrichment";

// Read Vite env vars from import.meta.env (or process.env in tests).
const getEnv = (key: string, fallback = ""): string => {
  // @ts-expect-error - Vite injects import.meta.env at build time
  if (typeof import.meta !== "undefined" && import.meta.env?.[key]) {
    // @ts-expect-error - Vite injects import.meta.env at build time
    return import.meta.env[key] as string;
  }
  if (typeof process !== "undefined" && process.env?.[key]) {
    return process.env[key] as string;
  }
  return fallback;
};

const firebaseConfig = {
  apiKey: getEnv("VITE_FIREBASE_API_KEY", ""),
  authDomain: getEnv("VITE_FIREBASE_AUTH_DOMAIN", ""),
  projectId: getEnv("VITE_FIREBASE_PROJECT_ID", ""),
  storageBucket: getEnv("VITE_FIREBASE_STORAGE_BUCKET", ""),
  messagingSenderId: getEnv("VITE_FIREBASE_MESSAGING_SENDER_ID", ""),
  appId: getEnv("VITE_FIREBASE_APP_ID", ""),
};

const recaptchaSiteKey = getEnv("VITE_RECAPTCHA_SITE_KEY", "");

const isDevMode = (): boolean => {
  // @ts-expect-error - Vite injects import.meta.env at build time
  return typeof import.meta !== "undefined" && !!import.meta.env?.DEV;
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let firestore: Firestore | null = null;

// Initialize Firebase only when a proper API key is set.
// This avoids errors in test environments where env vars are not configured.
// Callers should mock the exported functions in tests.
if (firebaseConfig.apiKey) {
  app = initializeApp(firebaseConfig);

  // getAuth() would also set up the popup resolver, which loads Google's
  // ~130 kB auth iframe on every page load. Only the Google sign-in needs it,
  // so it is passed there instead. The persistence list is getAuth()'s default.
  auth = initializeAuth(app, {
    persistence: [
      indexedDBLocalPersistence,
      browserLocalPersistence,
      browserSessionPersistence,
    ],
  });
  try {
    firestore = initializeFirestore(app, {
      localCache: persistentLocalCache(),
    });
  } catch (error) {
    // Persistence can fail if multiple tabs open or unsupported environment; ignore.
    console.warn("Could not enable Firestore persistence:", error);
  }

  // Only the Cypress build sets this, so the e2e suite runs against local
  // emulators (see firebase.json) and needs no real account or secrets.
  if (getEnv("VITE_USE_FIREBASE_EMULATOR") === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    if (firestore) connectFirestoreEmulator(firestore, "127.0.0.1", 8080);
  }
}

export { auth, firestore };

// App Check is needed by Firebase AI Logic (Gemini), see flightAiParser.ts, and
// by the flight-status Netlify function, which verifies the token before it
// spends AeroDataBox quota. Firestore and Auth do not enforce it, and
// firestore.rules never reads request.app. It used to run at module load, which
// put a third-party reCAPTCHA script and a token mint on the critical path of
// every launch for the sake of one optional feature. Call this before the first
// request that needs it instead; repeat calls reuse the same initialization.
let appCheckReady: Promise<AppCheck | null> | null = null;

export const ensureAppCheck = (): Promise<AppCheck | null> => {
  if (!appCheckReady) {
    appCheckReady = (async () => {
      if (!app) return null;

      // In dev, use the debug token instead of a real reCAPTCHA challenge.
      // Firebase exchanges a registered debug token for a genuine signed App
      // Check token, so the server verifies dev and production identically -
      // there is no dev-only bypass anywhere.
      if (isDevMode()) {
        // @ts-expect-error - documented Firebase debug-token global
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      }

      if (!recaptchaSiteKey) {
        if (!isDevMode()) {
          console.warn(
            "VITE_RECAPTCHA_SITE_KEY is not set: Firebase AI Logic and flight status requests will be rejected.",
          );
        }
        return null;
      }

      return initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    })();
  }
  return appCheckReady;
};

/**
 * Mints an App Check token for a call to our own backend, or returns null if
 * App Check is unavailable (not configured, or the attestation failed).
 * Callers decide whether that is fatal.
 */
export const getAppCheckToken = async (): Promise<string | null> => {
  try {
    const appCheck = await ensureAppCheck();
    if (!appCheck) return null;
    const { token } = await getAppCheckTokenFromSdk(appCheck);
    return token;
  } catch (err) {
    console.warn("Could not obtain an App Check token", err);
    return null;
  }
};

const googleProvider = new GoogleAuthProvider();

type FirebaseErrorLike = {
  code?: string;
  message?: string;
  _tokenResponse?: { error?: { message?: string } };
  customData?: { message?: string };
};

const getFirebaseErrorInfo = (err: unknown) => {
  if (!err || typeof err !== "object") {
    return { code: "auth/error", message: String(err) };
  }
  const error = err as FirebaseErrorLike;
  const code = error.code ?? "auth/error";
  const tokenMsg =
    error._tokenResponse?.error?.message || error.customData?.message;
  const serverMsg = error.message || tokenMsg || JSON.stringify(error);
  return { code, message: serverMsg };
};

// Bots never create accounts, so GA's sign_up count is the real-user signal.
// The gtag stub lives in index.html; it is absent in tests.
export const trackSignUp = (method: "google" | "email") =>
  (window as { gtag?: (...args: unknown[]) => void }).gtag?.(
    "event",
    "sign_up",
    { method },
  );

export const signInWithGoogle = async () => {
  if (!auth) throw new Error("Firebase not initialized");
  try {
    const result = await signInWithPopup(
      auth,
      googleProvider,
      browserPopupRedirectResolver,
    );
    if (getAdditionalUserInfo(result)?.isNewUser) trackSignUp("google");
    return result;
  } catch (err: unknown) {
    console.error("signInWithGoogle error:", err);
    const { code, message } = getFirebaseErrorInfo(err);
    throw new Error(`${code}: ${message}`);
  }
};

export const signInWithEmail = async (email: string, password: string) => {
  if (!auth) throw new Error("Firebase not initialized");
  try {
    return await signInWithEmailAndPassword(auth, email, password);
  } catch (err: unknown) {
    console.error("signInWithEmail error:", err);
    const { code, message } = getFirebaseErrorInfo(err);
    throw new Error(`${code}: ${message}`);
  }
};

export const signUpWithEmail = async (email: string, password: string) => {
  if (!auth) throw new Error("Firebase not initialized");
  try {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    trackSignUp("email");
    return result;
  } catch (err: unknown) {
    console.error("signUpWithEmail error:", err);
    const { code, message } = getFirebaseErrorInfo(err);
    throw new Error(`${code}: ${message}`);
  }
};

export const signOutUser = async () => {
  if (!auth) throw new Error("Firebase not initialized");
  return fbSignOut(auth);
};

const RECENT_LOGIN_MAX_AGE_MS = 4 * 60 * 1000;

const isNativeCapacitor = (): boolean =>
  typeof window !== "undefined" &&
  Boolean(
    (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
      ?.isNativePlatform?.(),
  );

const createCodedError = (code: string, message: string): Error => {
  const err = new Error(`${code}: ${message}`) as Error & { code?: string };
  err.code = code;
  return err;
};

/**
 * Permanently deletes all Firestore flight records owned by the currently
 * signed-in user and removes their Firebase Auth account.
 *
 * Re-authenticates before touching Firestore so we never delete flight records
 * if Firebase would reject deleteUser() with auth/requires-recent-login.
 */
export const deleteCurrentUserAccount = async (
  password?: string,
): Promise<void> => {
  if (!auth || !firestore) throw new Error("Firebase not initialized");
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw createCodedError("auth/no-current-user", "No signed-in user.");
  }

  try {
    const providers = currentUser.providerData.map((p) => p.providerId);
    const hasPasswordProvider = providers.includes("password");

    if (hasPasswordProvider && currentUser.email) {
      if (!password) {
        throw createCodedError(
          "auth/missing-password",
          "Password confirmation is required.",
        );
      }
      const credential = EmailAuthProvider.credential(
        currentUser.email,
        password,
      );
      await reauthenticateWithCredential(currentUser, credential);
    } else {
      const tokenResult = await currentUser.getIdTokenResult();
      const authTimeMs = Date.parse(tokenResult.authTime);
      const isStale =
        Number.isNaN(authTimeMs) ||
        Date.now() - authTimeMs > RECENT_LOGIN_MAX_AGE_MS;
      if (isStale) {
        if (!isNativeCapacitor() && providers.includes("google.com")) {
          await reauthenticateWithPopup(
            currentUser,
            googleProvider,
            browserPopupRedirectResolver,
          );
        } else {
          throw createCodedError(
            "auth/requires-recent-login",
            "Please sign out and sign back in before deleting your account.",
          );
        }
      }
    }

    const recordsCol = collection(firestore, "flights", currentUser.uid, "records");
    const snapshot = await getDocs(recordsCol);
    const docs = snapshot.docs;
    const chunkSize = 450;

    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(firestore);
      for (const recordDoc of docs.slice(i, i + chunkSize)) {
        batch.delete(recordDoc.ref);
      }
      await batch.commit();
    }

    await deleteUser(currentUser);
  } catch (err: unknown) {
    console.error("deleteCurrentUserAccount error:", err);
    const { code, message } = getFirebaseErrorInfo(err);
    throw createCodedError(code, message);
  }
};

export const onAuthStateChanged = (cb: (user: User | null) => void) => {
  if (!auth) {
    // In non-initialized environments, call back with null and return a noop unsubscribe
    cb(null);
    return () => {};
  }
  return fbOnAuthStateChanged(auth, cb);
};

export type AddFlightsResult = {
  successCount: number;
  errorCount: number;
  /** Document id per input flight, in order; null where its batch failed. */
  ids: (string | null)[];
};

/**
 * Add many flights for a given user using batched writes in chunks (max 500 per batch).
 * Each flight will get a serverTimestamp() on `created_at` and departure_date will be
 * saved as a Firestore Timestamp when possible.
 *
 * Chunks are committed independently: if one chunk fails, the remaining chunks are
 * still attempted and the failed rows are counted instead of aborting the whole import.
 *
 * @param uid - user id
 * @param flights - array of flight objects
 * @param progressCb - optional callback(progressPercent:number)
 * @returns counts of successfully written and failed flight records
 */
export const addFlightsForUser = async (
  uid: string,
  flights: Array<{ departure_date?: unknown } & Record<string, unknown>>,
  progressCb?: (p: number) => void,
): Promise<AddFlightsResult> => {
  if (!uid) throw new Error("No user ID provided");
  if (!firestore)
    throw new Error(
      "Firestore is not initialized. Please set Firebase config (VITE_FIREBASE_...) and initialize Firebase.",
    );
  const chunkSize = 450; // keep below 500 to be safe
  let processed = 0;
  let successCount = 0;
  let errorCount = 0;
  const ids: (string | null)[] = [];

  for (let i = 0; i < flights.length; i += chunkSize) {
    const chunk = flights.slice(i, i + chunkSize);
    const batch = writeBatch(firestore);
    const recordsCol = collection(firestore, "flights", uid, "records");
    const chunkIds: string[] = [];

    for (const f of chunk) {
      const data: { departure_date?: unknown } & Record<string, unknown> = {
        ...f,
      };
      const validDate = parseToDate(data.departure_date);
      if (validDate) {
        data.departure_date = Timestamp.fromDate(validDate);
      }
      // Stored like departure_date, so the two compare as calendar days.
      const arrivalDate = parseToDate(data.arrival_date);
      if (arrivalDate) data.arrival_date = Timestamp.fromDate(arrivalDate);
      data.created_at = serverTimestamp();
      Object.assign(data, await derivedFieldsForWrite(data as FlightCore));
      const ref = doc(recordsCol);
      chunkIds.push(ref.id);
      batch.set(ref, data);
    }

    try {
      await batch.commit();
      successCount += chunk.length;
      ids.push(...chunkIds);
    } catch (err) {
      errorCount += chunk.length;
      ids.push(...chunkIds.map(() => null));
      console.error("Failed to commit flight batch:", err);
    }

    processed += chunk.length;
    if (progressCb) progressCb(Math.round((processed / flights.length) * 100));
  }

  if (progressCb) progressCb(100);

  return { successCount, errorCount, ids };
};

export const addFlightForUser = async (
  uid: string,
  flight: { departure_date?: unknown } & Record<string, unknown>,
) => {
  if (!uid) throw new Error("No user ID provided");
  if (!firestore)
    throw new Error(
      "Firestore is not initialized. Please set Firebase config (VITE_FIREBASE_...) and initialize Firebase.",
    );
  const data: { departure_date?: unknown } & Record<string, unknown> = {
    ...flight,
  };
  const validDate = parseToDate(data.departure_date);
  if (validDate) {
    data.departure_date = Timestamp.fromDate(validDate);
  }
  const arrivalDate = parseToDate(data.arrival_date);
  if (arrivalDate) data.arrival_date = Timestamp.fromDate(arrivalDate);
  data.created_at = serverTimestamp();
  Object.assign(data, await derivedFieldsForWrite(data as FlightCore));
  return addDoc(collection(firestore, "flights", uid, "records"), data);
};

export { app, serverTimestamp, Timestamp };
