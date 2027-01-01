import { useAccess } from "../../app/useAccess";
import AccessPreview from "./AccessPreview";
import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { callOperation } from "../../api/operations";
import { queryClient } from "../../app/queryClient";
import { getPreferenceIdentity } from "../../app/backendIdentity";
import { useAuth } from "../../contexts/AuthContext";

export default function ServerAccessEditor({ userId, userRole }) {
  const { user, sessionGeneration } = useAuth();
  const {
    permissionsFor,
    policyQuery: policy,
    loading: accessLoading,
    error: accessError,
  } = useAccess();
  const requiredRead = permissionsFor("list_servers") ?? [];
  const identity = getPreferenceIdentity(user);
  const key = ["account-server-access", identity, sessionGeneration, userId];
  const access = useQuery(
    {
      queryKey: key,
      queryFn: ({ signal }) =>
        callOperation("get_account_server_access", {
          path: { user_id: userId },
          signal,
        }),
    },
    queryClient,
  );
  const servers = useQuery(
    {
      queryKey: ["access-servers", identity, sessionGeneration],
      queryFn: ({ signal }) => callOperation("list_access_servers", { signal }),
    },
    queryClient,
  );
  const accountPermissions = useQuery(
    {
      queryKey: ["account-permissions", identity, sessionGeneration, userId],
      queryFn: ({ signal }) =>
        callOperation("get_account_permissions", {
          path: { user_id: userId },
          signal,
        }),
    },
    queryClient,
  );
  const [mode, setMode] = useState("all");
  const [grants, setGrants] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const controllerRef = useRef(null);
  const dirtyRef = useRef(false);
  const syncedUserRef = useRef(userId);
  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(() => {
    if (syncedUserRef.current !== userId) {
      syncedUserRef.current = userId;
      dirtyRef.current = false;
      setError("");
      setMessage("");
    }
    if (access.data && !dirtyRef.current) {
      setMode(access.data.mode);
      setGrants(
        Object.fromEntries(
          access.data.grants.map((grant) => [
            grant.server_id,
            grant.permissions,
          ]),
        ),
      );
    }
  }, [access.data, userId]);
  const allowedAccountPermissions =
    accountPermissions.data?.effective_permissions ??
    policy.data?.role_permissions[userRole] ??
    [];
  const capabilities =
    policy.data?.server_permissions.filter((permission) =>
      allowedAccountPermissions.includes(permission),
    ) ?? [];
  function toggle(serverId, permission) {
    dirtyRef.current = true;
    setGrants((previous) => {
      const current = previous[serverId] ?? [];
      const next = current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...new Set([...requiredRead, ...current, permission])];
      return {
        ...previous,
        [serverId]:
          requiredRead.includes(permission) && current.includes(permission)
            ? []
            : next,
      };
    });
  }
  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    const abort = new AbortController();
    controllerRef.current = abort;
    try {
      await callOperation("set_account_server_access", {
        path: { user_id: userId },
        signal: abort.signal,
        body: {
          mode: mode === "assigned" ? "assigned" : "all",
          grants: Object.entries(grants)
            .filter(([, permissions]) => permissions.length)
            .map(([server_id, permissions]) => ({ server_id, permissions })),
        },
      });
      dirtyRef.current = false;
      setMessage("Server access saved.");
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (failure) {
      if (failure.name !== "AbortError") setError(failure.message);
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }
  const loadFailure =
    access.error?.message ||
    policy.error?.message ||
    accessError?.message ||
    servers.error?.message;
  const failure = error || loadFailure;
  return (
    <section className="settings-panel" aria-labelledby="server-access-heading">
      <h3 id="server-access-heading">Server access</h3>
      <p>
        Assignments narrow the capabilities allowed by this account’s role. New
        servers receive no automatic grant in assigned mode.
      </p>
      {failure && <p role="alert">{failure}</p>}
      {message && <p role="status">{message}</p>}
      {!access.isPending && (
        <AccessPreview
          operation="preview_account_server_access"
          path={{ user_id: userId }}
          body={{
            mode,
            grants: Object.entries(grants)
              .filter(([, permissions]) => permissions.length)
              .map(([server_id, permissions]) => ({ server_id, permissions })),
          }}
          servers={servers.data ?? []}
        />
      )}
      {access.isPending ||
      servers.isPending ||
      policy.isPending ||
      accessLoading ? (
        <p role="status">Loading server access…</p>
      ) : (
        <>
          <label className="form-label">
            Access mode
            <select
              className="form-input"
              value={mode}
              onChange={(event) => {
                dirtyRef.current = true;
                setMode(event.target.value);
              }}
            >
              <option value="all">All servers allowed by role</option>
              <option value="assigned">Assigned servers only</option>
            </select>
          </label>
          {mode === "assigned" &&
            servers.data?.map((server) => (
              <details key={server.id}>
                <summary>
                  {server.name} · {grants[server.id]?.length ?? 0} capabilities
                </summary>
                <div className="access-choice-list">
                  {capabilities.map((permission) => (
                    <label key={permission}>
                      <input
                        type="checkbox"
                        checked={
                          grants[server.id]?.includes(permission) ?? false
                        }
                        onChange={() => toggle(server.id, permission)}
                      />
                      {permission}
                    </label>
                  ))}
                </div>
              </details>
            ))}
          <button
            type="button"
            className="action-button primary-button"
            disabled={busy || Boolean(loadFailure)}
            onClick={save}
          >
            Save server access
          </button>
        </>
      )}
    </section>
  );
}
