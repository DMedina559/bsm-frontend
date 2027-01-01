import { validateBackendUrl } from "./backendUrl";
export { validateBackendUrl } from "./backendUrl";
import {
  getActiveInstance,
  getInstanceIssue,
  getSelectedInstanceUrl,
  ACTIVE_INSTANCE_KEY,
  isInstanceProfileKey,
  writeInstanceToken,
} from "./instanceProfiles";
import { createUrlResolver } from "@bedrock-server-manager/api-client/urls";
import { getApiProxyBasePath, serializeHttpUrl } from "../utils/basePath";
import { getAppConfig } from "./config";
import { localSettings, sessionSettings } from "./browserStorage";
const ports = { localStorage: localSettings, sessionStorage: sessionSettings };
const read = (area, key) => ports[area].getItem(key);
const write = (area, key, value) =>
  value === null
    ? ports[area].removeItem(key)
    : ports[area].setItem(key, value);
export function getApiBaseUrl() {
  if (getInstanceIssue())
    return getActiveInstance()?.url ?? getSelectedInstanceUrl();
  return (
    getActiveInstance()?.url ??
    read("localStorage", "api_base_url") ??
    getAppConfig().backendUrl
  );
}
export function getConnectionIdentity() {
  const url = new URL(
    getApiBaseUrl() || getApiProxyBasePath() || "/",
    window.location.origin,
  );
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}
/** Legacy mode name; the embedded default connection authenticates only by cookie. */
export function getAuthenticationMode() {
  return getAppConfig().mode === "embedded" &&
    !getActiveInstance() &&
    !getApiBaseUrl() &&
    !isTokenAuthentication()
    ? "cookie-recovery"
    : "bearer";
}
const tokenModeKey = () =>
  `bsm.workspace-token:${encodeURIComponent(getConnectionIdentity())}`;
export function isTokenAuthentication() {
  return (
    read("sessionStorage", tokenModeKey()) === "true" ||
    read("localStorage", tokenModeKey()) === "true"
  );
}
export function setTokenCredentials(token, remember = false) {
  clearCredentials();
  write(remember ? "localStorage" : "sessionStorage", tokenModeKey(), "true");
  writeInstanceToken(getConnectionIdentity(), token, remember, "workspace");
}
const credentialKey = () =>
  `bsm.credentials:${encodeURIComponent(getConnectionIdentity())}`;
export function getToken() {
  if (getAuthenticationMode() === "cookie-recovery") return null;
  const key = credentialKey();
  const current = read("sessionStorage", key) || read("localStorage", key);
  if (current) return current;
  // Unscoped legacy tokens cannot be attributed to a backend safely. Embedded
  // deployments can recover their cookie session through reauthentication.
  return null;
}
export function clearCredentials() {
  write("sessionStorage", tokenModeKey(), null);
  write("localStorage", tokenModeKey(), null);
  writeInstanceToken(getConnectionIdentity(), null, false, "workspace");
  for (const area of ["sessionStorage", "localStorage"]) {
    write(area, credentialKey(), null);
    write(area, "access_token", null);
  }
}
export function setCredentials(token, remember = false) {
  clearCredentials();
  writeInstanceToken(getConnectionIdentity(), token, remember, "workspace");
}
export function setApiBaseUrl(value) {
  const next = value ? validateBackendUrl(value) : "";
  clearCredentials();
  sessionSettings.removeItem(ACTIVE_INSTANCE_KEY);
  write("localStorage", "api_base_url", next || null);
  clearCredentials();
  window.dispatchEvent(new Event("bsm:connection-changed"));
}
export function resolveApiUrl(path) {
  const configured = getApiBaseUrl();
  const prefix = configured
    ? validateBackendUrl(configured)
    : getApiProxyBasePath();
  const base = new URL(prefix || "/", window.location.origin);
  const result = new URL(createUrlResolver(base.href)(path));
  return serializeHttpUrl(
    result,
    !configured && path.startsWith("/") && !path.startsWith("//"),
  );
}
export function resolveWebSocketUrl() {
  const url = new URL(resolveApiUrl("/api/v1/ws"), window.location.origin);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.href;
}
export function isSessionStorageEvent(event) {
  return (
    event.key === null ||
    event.key === "api_base_url" ||
    isInstanceProfileKey(event.key) ||
    event.key === "access_token" ||
    event.key === credentialKey() ||
    event.key === tokenModeKey()
  );
}
