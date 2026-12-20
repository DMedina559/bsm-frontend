import {
  readTrustedDevice,
  rememberTrustedDevice,
  forgetTrustedDevice,
} from "../app/trustedDevices";
import { getPasskeyAssertion } from "../app/passkeys";
import { authenticateIntegrationToken } from "../features/instances/tokenAuthentication";
import {
  isInstanceProfileKey,
  getInstanceIssue,
} from "../app/instanceProfiles";
import {
  getToken,
  getAuthenticationMode,
  getConnectionIdentity,
  setCredentials,
  setTokenCredentials,
  isTokenAuthentication,
  clearCredentials,
  isSessionStorageEvent,
} from "../app/connection";
import { application } from "../app/application";
import { callOperation } from "../api/operations";
import { sessionRuntime } from "../app/sessionRuntime";
import { queryClient } from "../app/queryClient";
import { operationCoordinator } from "../app/operationCoordinator";
import React, {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "../app/queryKeys";
import { getBackendIdentity } from "../app/backendIdentity";
import {
  captureStateRequest,
  reconcileResourceSnapshot,
} from "../app/applicationState";
import { stateReconciler } from "../app/stateReconciler";
import { logger } from "../utils/logger";

const AuthContext = createContext();

export const useAuth = () => use(AuthContext);

const subscribeSessionGeneration = (listener) =>
  sessionRuntime.onReset(listener);
const getSessionGeneration = () => sessionRuntime.capture().generation;

export const AuthProvider = ({ children }) => {
  const identityRef = useRef(null);
  const permissionRoleRef = useRef(null);
  const policyRevisionRef = useRef(null);
  const mfaEnrollmentRef = useRef(false);
  const socketConnectedOnceRef = useRef(false);
  const backendRef = useRef(getBackendIdentity());
  const authenticationModeRef = useRef(getAuthenticationMode());
  const instanceIssueRef = useRef(getInstanceIssue());
  const checkGenerationRef = useRef(0);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const sessionGeneration = useSyncExternalStore(
    subscribeSessionGeneration,
    getSessionGeneration,
    getSessionGeneration,
  );
  const [accountEnabled, setAccountEnabled] = useState(false);
  const backendIdentity = getBackendIdentity();
  const authenticationMode = getAuthenticationMode();
  const accountKey = useMemo(
    () => [
      ...queryKeys.account(),
      {
        backend: backendIdentity,
        generation: sessionGeneration,
        authenticationMode,
      },
    ],
    [backendIdentity, sessionGeneration, authenticationMode],
  );
  const accountQuery = useQuery(
    {
      queryKey: accountKey,
      queryFn: async ({ signal }) => {
        const ticket = captureStateRequest(signal);
        const data = await callOperation("get_account", { signal });
        if (data?.id == null && !data?.username)
          throw new Error("Invalid account response");
        return reconcileResourceSnapshot(
          "account",
          null,
          accountKey,
          data,
          ticket,
        );
      },
      enabled: accountEnabled,
      retry: false,
    },
    queryClient,
  );
  const user = accountEnabled ? (accountQuery.data ?? null) : null;
  const userRef = useRef(user);
  useLayoutEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    const previous = permissionRoleRef.current;
    const identity = JSON.stringify([
      getBackendIdentity(),
      user?.id ?? user?.username,
    ]);
    permissionRoleRef.current = user ? { identity, role: user.role } : null;
    if (user && previous?.identity === identity && previous.role !== user.role)
      void queryClient.invalidateQueries({ queryKey: queryKeys.account() });
  }, [user?.id, user?.username, user?.role, user]);
  const setUser = useCallback((data) => {
    if (data === null) {
      setAccountEnabled(false);
      queryClient.removeQueries({ queryKey: queryKeys.account() });
      return;
    }
    setAccountEnabled(true);
    queryClient.setQueryData(
      [
        ...queryKeys.account(),
        {
          backend: getBackendIdentity(),
          authenticationMode: getAuthenticationMode(),
          generation: sessionRuntime.capture().generation,
        },
      ],
      data,
    );
  }, []);
  const updateAccount = useCallback(
    async (patch) => {
      const ticket = captureStateRequest();
      await queryClient.cancelQueries({ queryKey: accountKey });
      if (!stateReconciler.current(ticket)) return;
      const previous = queryClient.getQueryData(accountKey);
      if (!previous) return;
      const updated = { ...previous, ...patch };
      stateReconciler.accept(["query", accountKey], updated, { ticket });
      queryClient.setQueryData(accountKey, updated);
    },
    [accountKey],
  );
  const resetSession = useCallback(() => {
    setAccountEnabled(false);
    policyRevisionRef.current = null;
    mfaEnrollmentRef.current = false;
    permissionRoleRef.current = null;
    socketConnectedOnceRef.current = false;
    application.reset();
  }, []);

  const checkUser = useCallback(async () => {
    const check = ++checkGenerationRef.current;
    await queryClient.cancelQueries({ queryKey: queryKeys.account() });
    const current = () => check === checkGenerationRef.current;
    if (getInstanceIssue()) {
      setUser(null);
      setNeedsSetup(false);
      setLoading(false);
      return;
    }
    // Always check setup status first if not logged in or to ensure correctness
    try {
      logger.debug("[Auth] Checking setup status");
      const setupData = await callOperation("get_setup_status");
      if (!current()) return;
      setNeedsSetup(setupData.needs_setup);
      if (setupData.needs_setup) {
        logger.info("[Auth] System needs setup", { setupData });
        resetSession();
        identityRef.current = null;
        setUser(null);
        setLoading(false);
        return; // Stop if setup is needed
      }
    } catch (e) {
      if (!current()) return;
      logger.warn("[Auth] Failed to check setup status", { error: e });
    }

    try {
      logger.debug("[Auth] Checking user status");
      // Check if we have a token in either storage (the transport handles retrieval)
      const ticket = captureStateRequest();
      if (!getToken() && getAuthenticationMode() === "bearer") {
        throw new Error("Sign in to this instance.");
      }
      let userData = await callOperation("get_account");
      if (!current()) return;
      if (userData?.id == null && !userData?.username)
        throw new Error("Invalid account response");
      logger.debug(`[Auth] User authenticated: ${userData?.username}`, {
        userData,
      });

      if (!current()) return;
      // Clear session-owned state before publishing the authenticated identity.
      // Do not perform cache mutations inside a React state updater.
      const nextIdentity = userData?.id ?? userData?.username ?? null;
      const completingEnrollment =
        identityRef.current === nextIdentity &&
        mfaEnrollmentRef.current &&
        !userData.mfa_enrollment_required;
      if (
        identityRef.current !== nextIdentity ||
        (policyRevisionRef.current !== null &&
          policyRevisionRef.current !== userData.policy_revision &&
          !completingEnrollment)
      ) {
        resetSession();
      } else if (stateReconciler.current(ticket)) {
        userData = reconcileResourceSnapshot(
          "account",
          null,
          [
            ...queryKeys.account(),
            {
              backend: getBackendIdentity(),
              authenticationMode: getAuthenticationMode(),
              generation: sessionRuntime.capture().generation,
            },
          ],
          userData,
          ticket,
        );
      }
      identityRef.current = nextIdentity;
      policyRevisionRef.current = userData.policy_revision ?? null;
      mfaEnrollmentRef.current = userData.mfa_enrollment_required === true;
      setUser(userData);
    } catch (error) {
      if (!current()) return;
      if (
        identityRef.current !== null &&
        error.status !== 401 &&
        error.status !== 403
      )
        return;
      logger.error("[Auth] Failed to check user status", { error });
      if (error.status === 401) {
        logger.info("[Auth] Unauthorized", { error });
      }
      resetSession();
      identityRef.current = null;
      setUser(null);
    } finally {
      if (current()) setLoading(false);
    }
  }, [resetSession, setUser]);

  useEffect(() => {
    if (
      accountQuery.error?.status !== 401 &&
      accountQuery.error?.status !== 403
    )
      return;
    identityRef.current = null;
    resetSession();
  }, [accountQuery.error, resetSession]);

  useEffect(() => {
    checkUser();
    return () => {
      checkGenerationRef.current += 1;
    };
    // The initial check runs once; subsequent checks are explicitly requested.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const changed = (event) => {
      if (event.type === "storage" && !isSessionStorageEvent(event)) return;
      if (
        (isInstanceProfileKey(event.key) ||
          event.type === "bsm:instances-changed") &&
        backendRef.current === getBackendIdentity() &&
        authenticationModeRef.current === getAuthenticationMode() &&
        instanceIssueRef.current === getInstanceIssue()
      )
        return;
      instanceIssueRef.current = getInstanceIssue();
      backendRef.current = getBackendIdentity();
      authenticationModeRef.current = getAuthenticationMode();
      if (event.key === "api_base_url") {
        // Credentials are backend-scoped. Discard ambiguous legacy tokens in this tab.
        try {
          sessionStorage.removeItem("access_token");
        } catch {
          /* Storage may be unavailable. */
        }
      }
      checkGenerationRef.current += 1;
      setLoading(true);
      resetSession();
      identityRef.current = null;
      setUser(null);
      void checkUser();
    };
    const accessChanged = (event) => {
      if (
        !event.detail?.backend ||
        event.detail.backend === getBackendIdentity()
      )
        void checkUser();
    };
    const socketConnected = () => {
      if (!socketConnectedOnceRef.current) {
        socketConnectedOnceRef.current = true;
        return;
      }
      void checkUser();
    };
    const instanceCredentials = (event) => {
      if (
        getAuthenticationMode() === "bearer" &&
        event.detail?.source !== "workspace" &&
        event.detail?.url === getBackendIdentity()
      )
        changed(event);
    };
    window.addEventListener("bsm:access-changed", accessChanged);
    window.addEventListener("bsm:credentials-changed", accessChanged);
    window.addEventListener("bsm:socket-connected", socketConnected);
    window.addEventListener("bsm:instance-credentials", instanceCredentials);
    window.addEventListener("bsm:instances-changed", changed);
    window.addEventListener("storage", changed);
    window.addEventListener("bsm:connection-changed", changed);
    return () => {
      window.removeEventListener("bsm:access-changed", accessChanged);
      window.removeEventListener("bsm:credentials-changed", accessChanged);
      window.removeEventListener("bsm:socket-connected", socketConnected);
      window.removeEventListener(
        "bsm:instance-credentials",
        instanceCredentials,
      );
      window.removeEventListener("bsm:instances-changed", changed);
      window.removeEventListener("storage", changed);
      window.removeEventListener("bsm:connection-changed", changed);
    };
    // Resource callbacks use refs and the latest generation rather than user state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (
      username,
      password,
      rememberMe = false,
      otp = "",
      signal,
      rememberDevice = false,
    ) => {
      if (isTokenAuthentication()) clearCredentials();
      checkGenerationRef.current += 1;
      resetSession();
      identityRef.current = null;
      setUser(null);
      logger.debug(`[Auth] Attempting login`, { username, rememberMe });
      const backend = getConnectionIdentity();
      const device =
        getAuthenticationMode() === "bearer"
          ? readTrustedDevice(username, backend)
          : undefined;
      const formData = new URLSearchParams();
      formData.append("grant_type", "password");
      formData.append("username", username);
      formData.append("password", password);
      formData.append("remember_me", rememberMe);
      if (otp) formData.append("otp", otp);
      if (rememberDevice) formData.append("remember_device", "true");
      if (device) formData.append("trusted_device_token", device);

      const attempt = checkGenerationRef.current;
      let data;
      try {
        data = await callOperation("login", { body: formData, signal });
      } catch (failure) {
        if (
          failure.mfaRequired &&
          attempt === checkGenerationRef.current &&
          device
        )
          forgetTrustedDevice(username, backend);
        throw failure;
      }

      if (attempt !== checkGenerationRef.current) return data;
      if (rememberDevice) rememberTrustedDevice(username, data, backend);
      if (data.access_token || getAuthenticationMode() === "cookie-recovery") {
        logger.info(`[Auth] Login successful`, { username });
        if (getAuthenticationMode() === "bearer")
          setCredentials(data.access_token, rememberMe);
        else clearCredentials();
      } else {
        logger.warn(`[Auth] Login failed or token missing`, { username });
      }

      await checkUser();
      return data;
    },
    [resetSession, setUser, checkUser],
  );

  const loginWithToken = useCallback(
    async (candidate, remember = false, signal) => {
      const backend = getBackendIdentity();
      const generation = sessionRuntime.capture().generation;
      const result = await authenticateIntegrationToken(backend, candidate, {
        signal,
      });
      if (
        signal?.aborted ||
        backend !== getBackendIdentity() ||
        generation !== sessionRuntime.capture().generation
      )
        throw new DOMException("Connection changed", "AbortError");
      checkGenerationRef.current += 1;
      resetSession();
      identityRef.current = null;
      setUser(null);
      setTokenCredentials(result.token, remember);
      authenticationModeRef.current = getAuthenticationMode();
      await checkUser();
      return result.account;
    },
    [resetSession, setUser, checkUser],
  );

  const loginWithPasskey = useCallback(
    async (username = "", rememberMe = false, signal) => {
      if (isTokenAuthentication()) clearCredentials();
      checkGenerationRef.current += 1;
      resetSession();
      identityRef.current = null;
      setUser(null);
      const trimmedUsername = username.trim() || null;
      logger.debug("[Auth] Attempting passkey login", {
        username: trimmedUsername,
        rememberMe,
      });
      const attempt = checkGenerationRef.current;
      const options = await callOperation("begin_passkey_login", {
        body: { username: trimmedUsername },
        signal,
      });
      if (attempt !== checkGenerationRef.current || signal?.aborted)
        return null;
      const credential = await getPasskeyAssertion(options.public_key, signal);
      if (attempt !== checkGenerationRef.current || signal?.aborted)
        return null;
      const data = await callOperation("complete_passkey_login", {
        body: {
          challenge_id: options.challenge_id,
          credential,
          remember_me: rememberMe,
        },
        signal,
      });
      if (attempt !== checkGenerationRef.current) return data;
      if (data.access_token || getAuthenticationMode() === "cookie-recovery") {
        logger.info("[Auth] Passkey login successful");
        if (getAuthenticationMode() === "bearer")
          setCredentials(data.access_token, rememberMe);
        else clearCredentials();
      } else {
        logger.warn("[Auth] Passkey login failed or token missing");
      }
      await checkUser();
      return data;
    },
    [resetSession, setUser, checkUser],
  );

  const logout = useCallback(
    async ({ server = true } = {}) => {
      const activeUser = userRef.current;
      checkGenerationRef.current += 1;
      identityRef.current = null;
      setUser(null);
      try {
        logger.info("[Auth] Logging out user", {
          username: activeUser?.username,
        });
        if (server && !activeUser?.credential_id) await callOperation("logout");
      } catch (e) {
        logger.warn("[Auth] Logout failed on server", { error: e });
      } finally {
        resetSession();
        clearCredentials();
        queryClient.clear();
        operationCoordinator.clear();
        identityRef.current = null;
        setUser(null);
      }
    },
    [resetSession, setUser],
  );

  const contextValue = useMemo(
    () => ({
      user,
      login,
      loginWithToken,
      loginWithPasskey,
      logout,
      loading,
      checkUser,
      updateAccount,
      needsSetup,
      sessionGeneration,
      status: loading ? "loading" : user ? "authenticated" : "unauthenticated",
    }),
    [
      user,
      login,
      loginWithToken,
      loginWithPasskey,
      logout,
      loading,
      checkUser,
      updateAccount,
      needsSetup,
      sessionGeneration,
    ],
  );

  return <AuthContext value={contextValue}>{children}</AuthContext>;
};
