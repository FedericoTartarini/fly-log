import { verifyAppCheckToken } from "./appCheck.js";

const AERODATABOX_HOST = "aerodatabox.p.rapidapi.com";

const ALLOWED_ORIGINS = new Set([
  "https://fly-log.netlify.app",
  "capacitor://localhost",
  "https://localhost",
  "http://localhost",
]);

const isAllowedOrigin = (origin) => {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
};

const corsHeadersFor = (event) => {
  const origin = event?.headers?.origin || event?.headers?.Origin;
  if (!isAllowedOrigin(origin)) return {};
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "X-Firebase-AppCheck, Content-Type",
    vary: "Origin",
  };
};

const jsonError = (statusCode, error, extraHeaders = {}) => ({
  statusCode,
  headers: { "content-type": "application/json", ...extraHeaders },
  body: JSON.stringify({ error }),
});

// This function lives in its own directory rather than flat in
// netlify/functions/ so that flight-status.test.js can sit next to it, as
// every other test in this repo does. Netlify only scans the top level of the
// functions directory: a subdirectory is one function whose entry point is
// <dirname>.js, and sibling files are never treated as functions. Flattening
// this back out makes `netlify dev` warn that "flight-status.test" is an
// invalid function name.
//
// Thin proxy: forwards AeroDataBox's response and status code unchanged.
// No caching, no matching logic - that lives client-side in
// src/utils/flightStatusService.ts, which knows the flight's own airports.
//
// Gated on Firebase App Check. The AeroDataBox free tier is 600 units a
// month, and the client-side cooldown protects nothing here - without this
// gate, anyone who learns the URL can drain the quota with curl. App Check
// answers the actual question ("did this come from the real app?") rather
// than authorising a particular user.
export const handler = async (event) => {
  const corsHeaders = corsHeadersFor(event);

  if (event?.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: "",
    };
  }

  // First, before the API key is read or any quota is spent.
  const appCheck = await verifyAppCheckToken(
    event.headers?.["x-firebase-appcheck"] ??
      event.headers?.["X-Firebase-AppCheck"],
  );
  if (!appCheck.ok) {
    return jsonError(appCheck.status, appCheck.error, corsHeaders);
  }

  const { flightNumber, date } = event.queryStringParameters || {};

  if (!flightNumber || !date) {
    return jsonError(400, "flightNumber and date are required", corsHeaders);
  }

  const apiKey = process.env.RAPIDAPI_AERODATABOX_KEY;
  if (!apiKey) {
    return jsonError(500, "AeroDataBox API key is not configured", corsHeaders);
  }

  const url = `https://${AERODATABOX_HOST}/flights/number/${encodeURIComponent(flightNumber)}/${encodeURIComponent(date)}`;

  let response;
  try {
    response = await fetch(url, {
      headers: {
        "x-rapidapi-host": AERODATABOX_HOST,
        "x-rapidapi-key": apiKey,
      },
    });
  } catch (err) {
    // Without this, a DNS or connection failure rejects the handler and
    // Netlify answers with an opaque non-JSON 5xx. The client only parses
    // JSON on a 2xx, but the contract is easier to reason about if every
    // response from this function is JSON.
    console.error("AeroDataBox request failed", err);
    return jsonError(
      502,
      "Could not reach the flight status provider",
      corsHeaders,
    );
  }

  const body = await response.text();

  return {
    statusCode: response.status,
    // Forward what upstream actually sent rather than asserting JSON over an
    // error page we did not generate.
    headers: {
      ...corsHeaders,
      "content-type":
        response.headers.get("content-type") ?? "application/json",
    },
    body,
  };
};
