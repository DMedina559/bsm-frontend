import { createUrlResolver } from "@bedrock-server-manager/api-client/urls";

export function validateBackendUrl(value, { allowMixedContent = false } = {}) {
  try {
    createUrlResolver(value);
  } catch {
    throw new Error(
      "Enter an HTTP or HTTPS URL without credentials, a query, or a fragment.",
    );
  }
  const url = new URL(value);
  if (
    !allowMixedContent &&
    window.location.protocol === "https:" &&
    url.protocol === "http:"
  )
    throw new Error(
      "An HTTPS page requires an HTTPS backend to avoid mixed content.",
    );
  return url.href.replace(/\/+$/, "");
}
