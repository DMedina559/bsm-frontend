import { createHttpTransport } from "@bedrock-server-manager/api-client/transport";
export { ApiError } from "@bedrock-server-manager/api-client/transport";
import { stateReconciler } from "../app/stateReconciler";
import { getBackendIdentity } from "../app/backendIdentity";
import { recordApiDeprecation } from "./apiVersionNotice";
/**
 * @fileoverview Core API client for making HTTP requests.
 * Handles fetch logic, headers, authentication, and response parsing.
 */
import { sessionRuntime } from "../app/sessionRuntime";
import { triggerBlobDownload } from "../utils/download";

import { logger } from "../utils/logger";

import {
  getToken,
  resolveApiUrl,
  getAuthenticationMode,
} from "../app/connection";
export {
  getApiBaseUrl,
  setApiBaseUrl,
  validateBackendUrl,
  resolveApiUrl,
  resolveWebSocketUrl,
} from "../app/connection";

/**
 * Sends an HTTP request to the API.
 *
 * @param {string} url - The URL to request. relative URLs are supported.
 * @param {object} [options={}] - Fetch options (method, body, headers, etc.).
 * @returns {Promise<any>} Resolves with the response data (JSON or null for 204).
 * @throws {ApiError} If the response status is not 2xx.
 */
const transport = createHttpTransport({
  resolveApiUrl,
  logger,
  captureSession: () => ({
    ...sessionRuntime.capture(),
    authenticationMode: getAuthenticationMode(),
  }),
  getToken,
  prepareRequest: ({ session, signal }) => {
    const stateTicket = stateReconciler.capture(signal);
    const authenticationMode =
      session.authenticationMode ?? getAuthenticationMode();
    return () => {
      if (
        !sessionRuntime.isCurrent(session) ||
        authenticationMode !== getAuthenticationMode() ||
        !stateReconciler.current(stateTicket) ||
        (session.backend && session.backend !== getBackendIdentity())
      )
        throw new DOMException("Session changed", "AbortError");
      signal.throwIfAborted();
    };
  },
});
let lastPolicyRevision = null;
const csrfTokens = new Map();
sessionRuntime.onReset(() => {
  csrfTokens.clear();
  lastPolicyRevision = null;
});
function waitForVerification({ backend, session, options, error }) {
  const signal = AbortSignal.any([
    session.signal,
    ...(options.signal ? [options.signal] : []),
    ...(options.session?.signal ? [options.session.signal] : []),
  ]);
  return new Promise((resolve, reject) => {
    const finish = (failure) => {
      signal.removeEventListener("abort", aborted);
      if (failure) reject(failure);
      else if (
        !sessionRuntime.isCurrent(session) ||
        getBackendIdentity() !== backend
      )
        reject(new DOMException("Session changed", "AbortError"));
      else resolve();
    };
    const aborted = () =>
      finish(signal.reason ?? new DOMException("Cancelled", "AbortError"));
    signal.addEventListener("abort", aborted, { once: true });
    if (signal.aborted) return aborted();
    const event = new CustomEvent("bsm:security-verification-required", {
      cancelable: true,
      detail: {
        backend,
        resume: () => finish(),
        cancel: () =>
          finish(
            new DOMException("Identity verification cancelled", "AbortError"),
          ),
      },
    });
    // A mounted verification dialog must explicitly claim ownership.
    if (window.dispatchEvent(event)) finish(error);
  });
}

export function request(url, options = {}) {
  return sendRequest(url, options);
}

function sendRequest(url, options, verified = false) {
  if (
    navigator.onLine === false &&
    !["GET", "HEAD", "OPTIONS"].includes(
      (options.method ?? "GET").toUpperCase(),
    )
  )
    return Promise.reject(
      new Error("Reconnect before making changes. Requests are not queued."),
    );
  const backend = getBackendIdentity();
  const authenticationMode = getAuthenticationMode();
  const session = options.session ?? {
    ...sessionRuntime.capture(),
    authenticationMode,
  };
  const generation = session.generation;
  let revision;
  let recentRequired = false;
  let mfaRequired = false;
  let passkeyRequired = false;
  let enrollmentRequired = false;
  const headers = new Headers(options.headers);
  headers.set(
    "X-BSM-Auth-Mode",
    authenticationMode === "bearer" ? "bearer" : "cookie",
  );
  const csrfEntry = csrfTokens.get(backend);
  if (
    csrfEntry &&
    csrfEntry.generation === generation &&
    authenticationMode !== "bearer"
  )
    headers.set("X-CSRF-Token", csrfEntry.token);

  return transport
    .request(url, {
      ...options,
      session,
      headers: Object.fromEntries(headers),
      onResponseMetadata: (metadata) => {
        revision = metadata.headers["x-bsm-policy-revision"];
        recentRequired = metadata.headers["x-bsm-recent-auth"] === "required";
        mfaRequired = metadata.headers["x-bsm-mfa"] === "required";
        passkeyRequired = metadata.headers["x-bsm-mfa"] === "passkey";
        enrollmentRequired =
          metadata.headers["x-bsm-mfa-enrollment"] === "required";
        if (
          metadata.headers["x-bsm-csrf-token"] &&
          getBackendIdentity() === backend &&
          sessionRuntime.capture().generation === generation
        )
          csrfTokens.set(backend, {
            generation,
            token: metadata.headers["x-bsm-csrf-token"],
          });
        if (
          (metadata.headers["deprecation"] || metadata.headers["sunset"]) &&
          getBackendIdentity() === backend
        )
          recordApiDeprecation(backend, {
            version: metadata.headers["x-bsm-api-version"] || "v1",
            deprecation: metadata.headers["deprecation"] || null,
            sunset: metadata.headers["sunset"] || null,
          });
        options.onResponseMetadata?.(metadata);
      },
      credentials: authenticationMode === "bearer" ? "omit" : "same-origin",
    })
    .then((data) => {
      if (
        revision &&
        sessionRuntime.capture().generation === generation &&
        getBackendIdentity() === backend
      ) {
        const previous = lastPolicyRevision;
        lastPolicyRevision = { backend, generation, revision };
        if (
          previous?.backend === backend &&
          previous.generation === generation &&
          previous.revision !== revision
        )
          setTimeout(() => {
            if (
              sessionRuntime.capture().generation === generation &&
              getBackendIdentity() === backend
            )
              window.dispatchEvent(
                new CustomEvent("bsm:access-changed", { detail: { backend } }),
              );
          }, 0);
      }
      return data;
    })
    .catch(async (error) => {
      if (error.status === 401 && mfaRequired) error.mfaRequired = true;
      if (error.status === 401 && passkeyRequired) error.passkeyRequired = true;
      if (
        error.status === 403 &&
        enrollmentRequired &&
        getBackendIdentity() === backend &&
        sessionRuntime.capture().generation === generation
      )
        window.dispatchEvent(
          new CustomEvent("bsm:credentials-changed", { detail: { backend } }),
        );
      if (
        error.status === 403 &&
        recentRequired &&
        !verified &&
        !error.committed &&
        ![
          "/api/v1/account/security",
          "/api/v1/account/security/verify",
          "/api/v1/account/security/passkeys/verify/options",
          "/api/v1/account/security/passkeys/verify",
        ].includes(url.split("?")[0]) &&
        sessionRuntime.isCurrent(session) &&
        getBackendIdentity() === backend
      ) {
        await waitForVerification({ backend, session, options, error });
        session.signal.throwIfAborted();
        options.signal?.throwIfAborted();
        options.session?.signal.throwIfAborted();
        if (
          !sessionRuntime.isCurrent(session) ||
          getBackendIdentity() !== backend
        )
          throw new DOMException("Session changed", "AbortError");
        return sendRequest(
          url,
          { ...options, session: options.session ?? session },
          true,
        );
      }
      throw error;
    });
}
/** Binary responses share authentication, cancellation, timeouts and API errors. */
export function getBlob(url, options = {}) {
  return request(url, { ...options, method: "GET", responseType: "blob" });
}
export async function downloadFile(url, filename = "download", options = {}) {
  const blob = await getBlob(url, options);
  triggerBlobDownload(blob, filename);
}
