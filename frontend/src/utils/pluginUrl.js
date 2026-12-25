import { resolveApiUrl } from "../api/transport";
import { getAppBasePath } from "./basePath";
import { isSafeUrl } from "./urlValidation";

function hasUnsafeUrlChars(value) {
  return (
    value.includes("\\") ||
    [...value].some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  );
}

/** Return an internal React Router path when a plugin navigation link targets /app/*. */
export function resolvePluginInternalRoute(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith("#") || /^https?:/i.test(trimmed))
    return null;
  if (!isSafeUrl(trimmed)) return null;
  try {
    const relative = new URL(trimmed, "http://plugin.invalid/");
    if (relative.pathname.startsWith("//")) return null;
    if (relative.pathname === "/app" || relative.pathname.startsWith("/app/")) {
      const subPath = relative.pathname.slice(4) || "/";
      if (subPath.startsWith("//")) return null;
      return `${subPath}${relative.search}${relative.hash}`;
    }
    return null;
  } catch {
    return null;
  }
}

/** Backend-relative plugin resources retain ingress; external URLs stay external. */
export function resolvePluginUrl(value, { navigation = false } = {}) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || hasUnsafeUrlChars(trimmed)) return null;
  if (navigation && trimmed.startsWith("#")) {
    return window.location.pathname + (window.location.search || "") + trimmed;
  }
  if (!isSafeUrl(trimmed)) return null;
  try {
    if (/^https?:/i.test(trimmed)) {
      const url = new URL(trimmed);
      if (
        !navigation &&
        window.location.protocol === "https:" &&
        url.protocol === "http:"
      )
        return null;
      return url.href;
    }
    const relative = new URL(trimmed, "http://plugin.invalid/");
    if (relative.pathname.startsWith("//")) return null;
    const path = relative.pathname + relative.search + relative.hash;
    if (
      navigation &&
      (relative.pathname === "/app" || relative.pathname.startsWith("/app/"))
    ) {
      const subPath = relative.pathname.slice(4) || "/";
      if (subPath.startsWith("//")) return null;
      const base = getAppBasePath().replace(/\/+$/, "");
      return `${base}${subPath}${relative.search}${relative.hash}`;
    }
    return resolveApiUrl(path);
  } catch {
    return null;
  }
}
