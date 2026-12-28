import React from "react";
import { useAuth } from "../contexts/AuthContext";
import { usePublicQuery } from "../app/publicRequests";
import { getAppConfig } from "../app/config";
import { getBackendIdentity } from "../app/backendIdentity";
import { inspectBackendContract, negotiateApiVersion } from "../api/operations";
import {
  getApiDeprecation,
  subscribeApiDeprecation,
} from "../api/apiVersionNotice";
import { contractMetadata } from "@bedrock-server-manager/api-client/metadata";

export default function BackendCompatibility({ allowAnonymous = false } = {}) {
  const { user } = useAuth();
  const isStandalone = getAppConfig().mode === "standalone";
  const backend = getBackendIdentity();
  const versionCheckEnabled = Boolean(user) || allowAnonymous;

  const headerDeprecation = React.useSyncExternalStore(
    subscribeApiDeprecation,
    () => getApiDeprecation(backend),
    () => null,
  );

  const versionQuery = usePublicQuery(
    ["backend-api-version"],
    ({ signal }) => negotiateApiVersion({ signal }),
    {
      enabled: versionCheckEnabled,
      staleTime: Infinity,
      gcTime: 300000,
    },
  );

  const capabilityQuery = usePublicQuery(
    ["backend-capabilities"],
    ({ signal }) => inspectBackendContract({ signal }),
    {
      enabled: Boolean(user) && isStandalone,
      staleTime: Infinity,
      gcTime: 300000,
    },
  );

  if (!versionCheckEnabled) return null;

  const versionData = versionQuery.data;
  const incompatible = versionData && versionData.compatible === false;
  const deprecatedNotice = versionData?.deprecated
    ? versionData.reason ||
      `HTTP API ${versionData.expectedVersion} is deprecated${versionData.sunset ? ` (sunset ${versionData.sunset})` : ""}.`
    : headerDeprecation
      ? `HTTP API ${headerDeprecation.version} is deprecated${headerDeprecation.sunset ? ` (sunset ${headerDeprecation.sunset})` : ""}. Update the frontend to use the latest API version.`
      : null;

  const notices = [];

  if (incompatible) {
    notices.push(
      <p key="api-incompatible" role="alert" className="message message-error">
        Incompatible backend API. {versionData.reason}
      </p>,
    );
  } else if (deprecatedNotice) {
    notices.push(
      <p key="api-deprecated" role="status" className="message message-warning">
        {deprecatedNotice}
      </p>,
    );
  }

  if (user && isStandalone) {
    if (capabilityQuery.error) {
      notices.push(
        <p
          key="capability-error"
          role="status"
          className="message message-warning"
        >
          Backend compatibility could not be verified.{" "}
          {capabilityQuery.error.message}
        </p>,
      );
    } else if (capabilityQuery.data?.missing.length) {
      notices.push(
        <details key="capability-missing" className="message message-warning">
          <summary>
            This backend lacks {capabilityQuery.data.missing.length} operations
            used by this UI.
          </summary>
          <p>
            Some features may be unavailable. UI contract:{" "}
            {contractMetadata.schemaHash.slice(0, 12)}.
          </p>
          <ul>
            {capabilityQuery.data.missing.map((id) => (
              <li key={id}>{id}</li>
            ))}
          </ul>
        </details>,
      );
    }
  }

  if (!notices.length) return null;
  return <>{notices}</>;
}
