import { useAccess } from "../../app/useAccess";
import AccessPreview from "./AccessPreview";
import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { callOperation } from "../../api/operations";
import { queryClient } from "../../app/queryClient";
import { getPreferenceIdentity } from "../../app/backendIdentity";
import { useAuth } from "../../contexts/AuthContext";

const PERSONAL_PERMISSIONS = new Set(["account:read", "account:manage"]);

function groupPermissions(descriptions = {}) {
  const groups = new Map();
  for (const permission of Object.keys(descriptions).sort()) {
    const [prefix] = permission.split(":");
    const group = prefix || "other";
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(permission);
  }
  return Array.from(groups.entries());
}

export default function AccountPermissionsEditor({
  userId,
  userRole,
  onSaved = undefined,
}) {
  const { user, sessionGeneration } = useAuth();
  const {
    policyQuery: policy,
    loading: accessLoading,
    error: accessError,
  } = useAccess();
  const identity = getPreferenceIdentity(user);
  const key = ["account-permissions", identity, sessionGeneration, userId];
  const accountPermissions = useQuery(
    {
      queryKey: key,
      queryFn: ({ signal }) =>
        callOperation("get_account_permissions", {
          path: { user_id: userId },
          signal,
        }),
    },
    queryClient,
  );

  const [mode, setMode] = useState(/** @type {"role" | "custom"} */ ("role"));
  const [selected, setSelected] = useState(/** @type {string[]} */ ([]));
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
    if (accountPermissions.data && !dirtyRef.current) {
      setMode(accountPermissions.data.mode);
      setSelected(
        accountPermissions.data.mode === "custom"
          ? accountPermissions.data.permissions
          : accountPermissions.data.effective_permissions,
      );
    }
  }, [accountPermissions.data, userId]);

  const rolePreset = policy.data?.role_permissions?.[userRole] ?? [];
  const displayedPermissions = mode === "role" ? rolePreset : selected;
  const permissionGroups = groupPermissions(policy.data?.permissions);

  function togglePermission(permission) {
    if (PERSONAL_PERMISSIONS.has(permission)) return;
    dirtyRef.current = true;
    const base = mode === "role" ? rolePreset : selected;
    const next = base.includes(permission)
      ? base.filter((item) => item !== permission)
      : [...new Set([...base, permission])].sort();
    setMode("custom");
    setSelected(next);
  }

  function applyPreset(presetRole) {
    dirtyRef.current = true;
    const preset = policy.data?.role_permissions?.[presetRole] ?? [];
    setMode("custom");
    setSelected([...preset].sort());
  }

  function handleModeChange(nextMode) {
    dirtyRef.current = true;
    const resolvedMode = nextMode === "custom" ? "custom" : "role";
    setMode(resolvedMode);
    if (resolvedMode === "custom" && selected.length === 0) {
      setSelected([...rolePreset].sort());
    }
  }

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    const abort = new AbortController();
    controllerRef.current = abort;
    try {
      await callOperation("set_account_permissions", {
        path: { user_id: userId },
        signal: abort.signal,
        body: {
          mode,
          permissions: mode === "custom" ? selected : [],
        },
      });
      dirtyRef.current = false;
      setMessage("Account permissions saved.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({
          queryKey: [
            "account-server-access",
            identity,
            sessionGeneration,
            userId,
          ],
        }),
      ]);
      onSaved?.();
    } catch (failure) {
      if (failure.name !== "AbortError") setError(failure.message);
    } finally {
      if (!abort.signal.aborted) setBusy(false);
    }
  }

  const loadFailure =
    accountPermissions.error?.message ||
    policy.error?.message ||
    accessError?.message;
  const failure = error || loadFailure;

  return (
    <section
      className="settings-panel"
      aria-labelledby="account-permissions-heading"
    >
      <h3 id="account-permissions-heading">Account permissions</h3>
      <p>
        Inherit grants from the account’s role or select custom permissions.
        Toggling any permission automatically switches to custom mode.
      </p>
      {failure && <p role="alert">{failure}</p>}
      {message && <p role="status">{message}</p>}
      {!accountPermissions.isPending && !policy.isPending && (
        <AccessPreview
          operation="preview_account_permissions"
          path={{ user_id: userId }}
          body={{
            mode,
            permissions: mode === "custom" ? selected : [],
          }}
        />
      )}
      {accountPermissions.isPending || policy.isPending || accessLoading ? (
        <p role="status">Loading account permissions…</p>
      ) : (
        <>
          <label className="form-label">
            Permission mode
            <select
              className="form-input"
              value={mode}
              onChange={(event) => handleModeChange(event.target.value)}
            >
              <option value="role">Inherit role ({userRole})</option>
              <option value="custom">Custom permissions</option>
            </select>
          </label>
          <div
            className="access-choice-list"
            role="group"
            aria-label="Role presets"
          >
            {["user", "moderator", "admin"].map((presetRole) => (
              <button
                key={presetRole}
                type="button"
                className="action-button secondary compact"
                disabled={busy}
                onClick={() => applyPreset(presetRole)}
              >
                Use {presetRole} preset
              </button>
            ))}
          </div>
          {permissionGroups.map(([group, perms]) => (
            <details key={group} open={mode === "custom"}>
              <summary>
                {group} ·{" "}
                {
                  perms.filter((permission) =>
                    displayedPermissions.includes(permission),
                  ).length
                }
                /{perms.length}
              </summary>
              <div className="access-choice-list">
                {perms.map((permission) => {
                  const lockedPersonal = PERSONAL_PERMISSIONS.has(permission);
                  const checked =
                    lockedPersonal || displayedPermissions.includes(permission);
                  return (
                    <label
                      key={permission}
                      title={policy.data?.permissions?.[permission] || ""}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy || lockedPersonal}
                        onChange={() => togglePermission(permission)}
                      />
                      {permission}
                    </label>
                  );
                })}
              </div>
            </details>
          ))}
          <button
            type="button"
            className="action-button primary-button"
            disabled={busy || Boolean(loadFailure)}
            onClick={save}
          >
            Save permissions
          </button>
        </>
      )}
    </section>
  );
}
