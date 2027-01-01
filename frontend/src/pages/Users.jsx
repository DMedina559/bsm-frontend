import { useAccess } from "../app/useAccess";
import AccountPermissionsEditor from "../components/access/AccountPermissionsEditor";
import Sessions from "../components/access/Sessions";
import Passkeys from "../components/access/Passkeys";
import ServerAccessEditor from "../components/access/ServerAccessEditor";
import "../styles/access.css";
import "../styles/users.css";
import { callOperation } from "../api/operations";
import QueryStatus from "../components/QueryStatus";
import { queryKeys } from "../app/queryKeys";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import Modal from "../components/Modal";
import { LoadingState } from "../components/ui";
import { useDialog } from "../contexts/DialogContext";
import React, { useMemo, useState } from "react";
import { useToast } from "../contexts/ToastContext";

import {
  Trash2,
  UserPlus,
  Shield,
  RefreshCw,
  Copy,
  Check,
  UserCog,
  Ban,
  Lock,
  Unlock,
  Link2,
  Unlink,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { logger } from "../utils/logger";
const PERSONAL_PERMISSIONS = new Set(["account:read", "account:manage"]);

const Users = () => {
  const { can, policyQuery } = useAccess();
  const { confirmAction } = useDialog();
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState(
    /** @type {import("@bedrock-server-manager/api-client/contract").components["schemas"]["UserResponse"] | null} */ (
      null
    ),
  );

  // Invite state
  const [inviteRole, setInviteRole] = useState(
    /** @type {"admin" | "moderator" | "user"} */ ("user"),
  );
  const [invitePermissionMode, setInvitePermissionMode] = useState(
    /** @type {"role" | "custom"} */ ("role"),
  );
  const [invitePermissions, setInvitePermissions] = useState(
    /** @type {string[]} */ ([]),
  );
  const [generatedLink, setGeneratedLink] = useState(null);
  const [copied, setCopied] = useState(false);

  // Edit state
  const [editRole, setEditRole] = useState(
    /** @type {"admin" | "moderator" | "user"} */ ("user"),
  );
  const [editActive, setEditActive] = useState(true);
  const [playerToLinkId, setPlayerToLinkId] = useState("");
  const { addToast } = useToast();
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [queryKeys.users(), queryKeys.globalPlayers()],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const actionLoading = write.isPending;

  const { user: currentUser } = useAuth();
  const resourceQuery = useResourceQuery("users", undefined);
  const users = resourceQuery.data ?? [];
  const loading = resourceQuery.isFetching;
  const canListPlayers = can("list_players");
  const canLinkPlayers = can("link_player_user") && canListPlayers;
  const globalPlayersQuery = useResourceQuery("globalPlayers", undefined, {
    enabled: canListPlayers,
  });
  const globalPlayers = useMemo(
    () => globalPlayersQuery.data ?? [],
    [globalPlayersQuery.data],
  );
  const linkedPlayersByUserId = useMemo(() => {
    const map = new Map();
    for (const player of globalPlayers) {
      if (player.user_id != null) {
        const list = map.get(player.user_id) ?? [];
        list.push(player);
        map.set(player.user_id, list);
      }
    }
    return map;
  }, [globalPlayers]);
  const fetchUsers = async () => {
    const result = await resourceQuery.refetch();
    if (result.error) addToast(result.error.message, "error");
    return result.isSuccess;
  };
  const handleRefresh = async () => {
    const success = await fetchUsers();
    if (success) {
      addToast("Users list refreshed", "success");
    }
  };
  const handleDelete = async (userToDelete) => {
    if (userToDelete.role === "admin") {
      const adminCount = users.filter(
        (u) => u.role === "admin" && u.is_active,
      ).length;
      if (adminCount <= 1) {
        addToast(
          "Cannot delete the last active administrator account.",
          "error",
        );
        return;
      }
    }
    if (
      !(await confirmAction({
        title: "Delete user",
        message: `Are you sure you want to delete user ${userToDelete.username}?`,
        confirmLabel: "Delete user",
        variant: "danger",
      }))
    )
      return;

    try {
      await writeOperation("delete_user", {
        path: { user_id: userToDelete.id },
      });
      addToast(`User ${userToDelete.username} deleted.`, "success");
      await fetchUsers();
    } catch (error) {
      logger.error("[Users] Delete failed", {
        error,
        userId: userToDelete?.id,
        username: userToDelete?.username,
      });
      addToast(error.message || "Failed to delete user.", "error");
    }
  };
  const handleGenerateLink = async (e) => {
    e.preventDefault();

    try {
      const response = await writeOperation("generate_registration_token", {
        body: {
          role: inviteRole,
          ...(invitePermissionMode === "custom"
            ? {
                permission_mode: /** @type {"custom"} */ ("custom"),
                permissions: invitePermissions,
              }
            : {}),
        },
      });
      logger.debug("[Users] Generate token response", {
        inviteRole,
        hasRegistrationUrl: Boolean(response?.registration_url),
      });
      if (response && response.registration_url) {
        let finalLink = response.registration_url;
        try {
          const urlObj = new URL(response.registration_url);
          finalLink = `${window.location.origin}${urlObj.pathname}`;
        } catch {
          if (response.registration_url.startsWith("/")) {
            finalLink = `${window.location.origin}${response.registration_url}`;
          }
        }
        setGeneratedLink(finalLink);
        addToast("Invitation link generated.", "success");
      } else {
        addToast("Failed to generate link.", "error");
      }
    } catch (error) {
      addToast(error.message || "Failed to generate invitation link.", "error");
    }
  };
  const openEditModal = (user) => {
    if (user.id === currentUser?.id) {
      addToast(
        "You cannot edit your own role/status here. Go to 'Account' page.",
        "warning",
      );
      return;
    }
    setEditingUser(user);
    setEditRole(user.role);
    setEditActive(user.is_active);
    setPlayerToLinkId("");
    setShowEditModal(true);
  };
  const handleLinkPlayer = async () => {
    if (!editingUser || !playerToLinkId) return;
    const playerId = Number(playerToLinkId);
    if (!Number.isInteger(playerId)) return;
    try {
      const response = await writeOperation("link_player_user", {
        path: { player_id: playerId },
        body: { user_id: editingUser.id },
      });
      setPlayerToLinkId("");
      addToast(
        response?.message || `Linked player to ${editingUser.username}.`,
        "success",
      );
    } catch (error) {
      addToast(error.message || "Failed to link player.", "error");
    }
  };
  const handleUnlinkPlayer = async (player) => {
    if (!editingUser || typeof player?.id !== "number") return;
    try {
      const response = await writeOperation("link_player_user", {
        path: { player_id: player.id },
        body: { user_id: null },
      });
      addToast(
        response?.message ||
          `Unlinked ${player.name} from ${editingUser.username}.`,
        "success",
      );
    } catch (error) {
      addToast(error.message || "Failed to unlink player.", "error");
    }
  };
  const saveUserChanges = async () => {
    if (!editingUser) return;

    try {
      let updated = false;

      // Update Role if changed
      if (editRole !== editingUser.role) {
        await writeOperation("update_user_role", {
          path: { user_id: editingUser.id },
          body: {
            role: editRole,
          },
        });
        setEditingUser((previous) =>
          previous ? { ...previous, role: editRole } : previous,
        );
        updated = true;
      }

      // Update Status if changed
      if (editActive !== editingUser.is_active) {
        const endpoint = editActive ? "enable" : "disable";
        await writeOperation(
          /** @type {const} */ ({
            enable: "enable_user",
            disable: "disable_user",
          })[endpoint],
          { path: { user_id: editingUser.id } },
        );
        setEditingUser((previous) =>
          previous ? { ...previous, is_active: editActive } : previous,
        );
        updated = true;
      }
      if (updated) {
        addToast(
          `User ${editingUser.username} updated successfully.`,
          "success",
        );
        setShowEditModal(false);
        setEditingUser(null);
        await fetchUsers();
      } else {
        addToast("No changes made.", "info");
        setShowEditModal(false);
      }
    } catch (error) {
      logger.error("[Users] Update failed", {
        error,
        editingUser,
      });
      addToast(error.message || "Failed to update user.", "error");
    }
  };
  const copyToClipboard = async () => {
    if (generatedLink) {
      try {
        await navigator.clipboard.writeText(generatedLink);
      } catch {
        addToast(
          "Could not copy the link. Select and copy it manually.",
          "error",
        );
        return;
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      addToast("Link copied to clipboard", "success");
    }
  };
  const closeInviteModal = () => {
    setShowInviteModal(false);
    setGeneratedLink(null);
    setInviteRole("user");
    setInvitePermissionMode("role");
    setInvitePermissions([]);
  };
  const inviteRolePreset =
    policyQuery.data?.role_permissions?.[inviteRole] ?? [];
  const displayedInvitePermissions =
    invitePermissionMode === "role" ? inviteRolePreset : invitePermissions;
  const allPolicyPermissions = Object.keys(
    policyQuery.data?.permissions ?? {},
  ).sort();
  const toggleInvitePermission = (permission) => {
    if (PERSONAL_PERMISSIONS.has(permission)) return;
    const base =
      invitePermissionMode === "role" ? inviteRolePreset : invitePermissions;
    const next = base.includes(permission)
      ? base.filter((item) => item !== permission)
      : [...new Set([...base, permission])].sort();
    setInvitePermissionMode("custom");
    setInvitePermissions(next);
  };
  const canManageUsers = can("update_user_role");
  return (
    <div className="container users-page">
      <QueryStatus query={resourceQuery} />
      <div className="header">
        <h1>User Management</h1>
        <div className="header-actions">
          <button
            className="action-button secondary"
            onClick={handleRefresh}
            disabled={loading || actionLoading}
            type="button"
          >
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={loading ? "spin" : ""}
            />
            Refresh
          </button>
          {can("generate_registration_token") && (
            <button
              className="action-button"
              onClick={() => setShowInviteModal(true)}
              disabled={actionLoading}
              type="button"
            >
              <UserPlus size={16} aria-hidden="true" />
              Invite User
            </button>
          )}
        </div>
      </div>

      {loading && users.length === 0 ? (
        <LoadingState label="Loading users…" />
      ) : (
        <div className="table-responsive-wrapper">
          <table className="server-table responsive-card-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                {canListPlayers && <th>Linked Players</th>}
                <th>Status</th>
                <th className="actions-column">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const linkedPlayers = linkedPlayersByUserId.get(user.id) ?? [];
                return (
                  <tr
                    key={user.id}
                    className={
                      user.is_active ? undefined : "users-row-inactive"
                    }
                  >
                    <td data-label="Username">
                      <span>
                        <span className="users-name">{user.username}</span>
                        {currentUser && currentUser.id === user.id && (
                          <span className="users-self-tag">(You)</span>
                        )}
                      </span>
                    </td>
                    <td data-label="Role">
                      <span
                        className={`badge badge-${user.role} users-role-badge`}
                      >
                        <Shield size={12} aria-hidden="true" />
                        {user.role}
                      </span>
                      {user.permission_mode === "custom" && (
                        <span className="badge users-role-badge">Custom</span>
                      )}
                    </td>
                    {canListPlayers && (
                      <td data-label="Linked Players">
                        {linkedPlayers.length > 0 ? (
                          <div className="users-linked-players">
                            {linkedPlayers.map((player) => (
                              <span
                                key={player.id}
                                className="users-linked-player-pill"
                                title={
                                  player.alias
                                    ? `${player.name} (${player.alias})`
                                    : player.name
                                }
                              >
                                <Link2 size={11} aria-hidden="true" />
                                {player.name}
                                {player.alias ? ` (${player.alias})` : ""}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="users-muted-text">—</span>
                        )}
                      </td>
                    )}
                    <td data-label="Status">
                      {user.is_active ? (
                        <span className="status-indicator status-running users-status-indicator">
                          <Check size={14} aria-hidden="true" /> Active
                        </span>
                      ) : (
                        <span className="status-indicator status-stopped users-status-indicator">
                          <Ban size={14} aria-hidden="true" /> Disabled
                        </span>
                      )}
                    </td>
                    <td className="actions-column" data-label="Actions">
                      <div className="table-actions table-actions-right">
                        {canManageUsers && (
                          <>
                            <button
                              className="action-button secondary compact"
                              onClick={() => openEditModal(user)}
                              title="Edit User"
                              disabled={
                                actionLoading || user.id === currentUser?.id
                              }
                              type="button"
                              aria-label={`Edit ${user.username}`}
                            >
                              <UserCog size={14} aria-hidden="true" /> Edit
                            </button>
                            <button
                              className="action-button danger-button compact"
                              onClick={() => handleDelete(user)}
                              title="Delete User"
                              disabled={
                                actionLoading || user.id === currentUser?.id
                              }
                              type="button"
                              aria-label={`Delete ${user.username}`}
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {users.length === 0 && (
                <tr className="no-servers-row">
                  <td
                    colSpan={canListPlayers ? 5 : 4}
                    className="empty-state-box"
                  >
                    No users found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <Modal
          title={<>Invite New User</>}
          onClose={closeInviteModal}
          closeDisabled={actionLoading}
        >
          {!generatedLink ? (
            <form onSubmit={handleGenerateLink}>
              <div className="users-modal-section">
                <p className="users-modal-description">
                  Generate a secure registration link to send to a new user.
                  This link will be valid for 24 hours.
                </p>
                <div className="users-modal-field">
                  <label className="form-label" htmlFor="users-field-1">
                    Select Role
                  </label>
                  <select
                    className="form-input"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    id="users-field-1"
                  >
                    <option value="user">User (Read Only)</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                {can("set_account_permissions") &&
                  allPolicyPermissions.length > 0 && (
                    <div className="users-modal-field">
                      <label
                        className="form-label"
                        htmlFor="users-invite-permission-mode"
                      >
                        Permissions
                      </label>
                      <select
                        className="form-input"
                        id="users-invite-permission-mode"
                        value={invitePermissionMode}
                        onChange={(e) => {
                          const nextMode =
                            e.target.value === "custom" ? "custom" : "role";
                          setInvitePermissionMode(nextMode);
                          if (
                            nextMode === "custom" &&
                            invitePermissions.length === 0
                          ) {
                            setInvitePermissions([...inviteRolePreset].sort());
                          }
                        }}
                      >
                        <option value="role">
                          Inherit role ({inviteRole})
                        </option>
                        <option value="custom">Custom permissions</option>
                      </select>
                      <details open={invitePermissionMode === "custom"}>
                        <summary>
                          Select permissions (
                          {displayedInvitePermissions.length} selected)
                        </summary>
                        <div className="access-choice-list">
                          {allPolicyPermissions.map((permission) => {
                            const lockedPersonal =
                              PERSONAL_PERMISSIONS.has(permission);
                            const checked =
                              lockedPersonal ||
                              displayedInvitePermissions.includes(permission);
                            return (
                              <label key={permission}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={actionLoading || lockedPersonal}
                                  onChange={() =>
                                    toggleInvitePermission(permission)
                                  }
                                />
                                {permission}
                              </label>
                            );
                          })}
                        </div>
                      </details>
                    </div>
                  )}
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={closeInviteModal}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="action-button"
                  disabled={actionLoading}
                >
                  Generate Link
                </button>
              </div>
            </form>
          ) : (
            <div className="users-modal-section">
              <p className="users-invite-success">
                Link generated successfully!
              </p>
              <div className="users-invite-link-row">
                <input
                  type="text"
                  className="form-input"
                  value={generatedLink}
                  aria-label="Generated invite link"
                  readOnly
                />
                <button
                  className="action-button"
                  onClick={copyToClipboard}
                  title="Copy to clipboard"
                  type="button"
                  aria-label="Copy to clipboard"
                >
                  {copied ? (
                    <Check size={16} aria-hidden="true" />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="action-button secondary"
                  onClick={closeInviteModal}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Edit User Modal */}
      {showEditModal && editingUser && (
        <Modal
          title={<>Edit User: {editingUser.username}</>}
          onClose={() => setShowEditModal(false)}
          closeDisabled={actionLoading}
        >
          {can("list_account_login_sessions") &&
            editingUser.id !== currentUser?.id && (
              <>
                <Sessions
                  key={`sessions-${editingUser.id}`}
                  userId={editingUser.id}
                />
                <Passkeys
                  key={`passkeys-${editingUser.id}`}
                  userId={editingUser.id}
                />
              </>
            )}
          {can("get_account_permissions") &&
            editingUser.id !== currentUser?.id && (
              <AccountPermissionsEditor
                key={`perms-${editingUser.id}`}
                userId={editingUser.id}
                userRole={editingUser.role}
                onSaved={fetchUsers}
              />
            )}
          {can("get_account_server_access") &&
            editingUser.role !== "admin" &&
            editingUser.id !== currentUser?.id && (
              <ServerAccessEditor
                key={editingUser.id}
                userId={editingUser.id}
                userRole={editingUser.role}
              />
            )}
          <div className="users-modal-section">
            <div className="users-modal-field">
              <label className="form-label" htmlFor="users-field-2">
                Role
              </label>
              <select
                className="form-input"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                disabled={editingUser.id === currentUser?.id || actionLoading}
                id="users-field-2"
              >
                <option value="user">User (Read Only)</option>
                <option value="moderator">Moderator</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="users-modal-field">
              <label className="form-label">Account Status</label>
              <button
                type="button"
                className={`action-button users-status-toggle-btn ${editActive ? "success-button" : "danger-button"}`}
                onClick={() => setEditActive(!editActive)}
                disabled={editingUser.id === currentUser?.id || actionLoading}
              >
                {editActive ? (
                  <>
                    <Unlock size={16} aria-hidden="true" />
                    Account Active
                  </>
                ) : (
                  <>
                    <Lock size={16} aria-hidden="true" />
                    Account Disabled
                  </>
                )}
              </button>
              <small className="users-status-help">
                {editActive ? "User can log in." : "User cannot log in."}
              </small>
            </div>

            {canLinkPlayers && (
              <div className="users-modal-field">
                <label
                  className="form-label"
                  htmlFor="users-link-player-select"
                >
                  Linked Minecraft Players
                </label>
                <div className="users-linked-editor-list">
                  {(linkedPlayersByUserId.get(editingUser.id) ?? []).length >
                  0 ? (
                    (linkedPlayersByUserId.get(editingUser.id) ?? []).map(
                      (player) => (
                        <div
                          key={player.id}
                          className="users-linked-editor-item"
                        >
                          <span>
                            <strong>{player.name}</strong>
                            {player.alias ? ` (${player.alias})` : ""}
                          </span>
                          <button
                            type="button"
                            className="action-button secondary compact"
                            onClick={() => handleUnlinkPlayer(player)}
                            disabled={actionLoading}
                            aria-label={`Unlink ${player.name}`}
                          >
                            <Unlink size={12} aria-hidden="true" /> Unlink
                          </button>
                        </div>
                      ),
                    )
                  ) : (
                    <small className="users-status-help">
                      No Minecraft players linked to this user.
                    </small>
                  )}
                </div>
                <div className="users-linked-editor-add">
                  <select
                    id="users-link-player-select"
                    className="form-input"
                    value={playerToLinkId}
                    onChange={(e) => setPlayerToLinkId(e.target.value)}
                    disabled={actionLoading}
                  >
                    <option value="">Select player to link…</option>
                    {globalPlayers
                      .filter((player) => player.user_id !== editingUser.id)
                      .map((player) => (
                        <option key={player.id} value={String(player.id)}>
                          {player.name}
                          {player.alias ? ` (${player.alias})` : ""}
                          {player.linked_username
                            ? ` · linked to @${player.linked_username}`
                            : ""}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    className="action-button secondary compact"
                    onClick={handleLinkPlayer}
                    disabled={actionLoading || !playerToLinkId}
                  >
                    <Link2 size={14} aria-hidden="true" /> Link
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="action-button secondary"
              onClick={() => {
                setShowEditModal(false);
                setEditingUser(null);
              }}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              className="action-button"
              onClick={saveUserChanges}
              disabled={actionLoading}
            >
              Save Changes
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};
export default Users;
