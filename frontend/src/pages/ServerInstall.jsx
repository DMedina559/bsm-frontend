import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import { useResourceMutation, useResourceQuery } from "../app/resourceQueries";
import { useAccess } from "../app/useAccess";
import FileUploadDropzone from "../components/FileUploadDropzone";
import Timestamp from "../components/Timestamp";
import { ToggleSwitch } from "../components/ui";
import { useDialog } from "../contexts/DialogContext";
import { useServerInstallation } from "../features/servers/useServerInstallation";
import { formatByteValue } from "../utils/metricUnits";
import React, { useState, useCallback } from "react";
import { useToast } from "../contexts/ToastContext";
import { useServer } from "../contexts/ServerContext";
import { useNavigate } from "react-router-dom";
import { FileArchive, PlusSquare, RefreshCw, Trash2 } from "lucide-react";
import "../styles/server-forms.css";

function formatCustomZipOption(item) {
  const details = [];
  if (item.detected_version) details.push(`v${item.detected_version}`);
  if (typeof item.size_bytes === "number")
    details.push(formatByteValue(item.size_bytes));
  return details.length > 0
    ? `${item.filename} (${details.join(" · ")})`
    : item.filename;
}

const ServerInstall = () => {
  const { addToast } = useToast();
  const { confirmAction } = useDialog();
  const { access } = useAccess();
  const navigate = useNavigate();
  const { refreshServers, setSelectedServer } = useServer();
  const onInstalled = useCallback(
    async (name, assertCurrent) => {
      await refreshServers();
      assertCurrent();
      if ((await setSelectedServer(name)) === false) return;
      assertCurrent();
      navigate("/server-properties", { state: { setupFlow: true } });
    },
    [navigate, refreshServers, setSelectedServer],
  );
  const installation = useServerInstallation(onInstalled);
  const loading = installation.loading;
  const [formData, setFormData] = useState({
    server_name: installation.serverName ?? "",
    server_version: "LATEST",
    server_zip_path: "",
    overwrite: false,
  });
  const [specificVersion, setSpecificVersion] = useState("");
  const downloadsQuery = useResourceQuery("downloads");
  const customZips = downloadsQuery.data ?? [];

  const uploadAccessState = access("upload_custom_zip").state;
  const deleteAccessState = access("delete_custom_zip").state;
  const canUploadCustomZip =
    uploadAccessState !== "denied" && uploadAccessState !== "unsupported";
  const canDeleteCustomZip =
    deleteAccessState !== "denied" && deleteAccessState !== "unsupported";

  const uploadCustomZip = useResourceMutation(
    ({ file, overwrite = false }, { session, signal }) => {
      const body = new FormData();
      body.append("file", file);
      return callOperation("upload_custom_zip", {
        body,
        ...(overwrite ? { query: { overwrite: true } } : {}),
        session,
        signal,
        timeout: 0,
      });
    },
    [queryKeys.downloads()],
  );

  const deleteCustomZip = useResourceMutation(
    (filename, { session, signal }) =>
      callOperation("delete_custom_zip", {
        path: { filename },
        session,
        signal,
      }),
    [queryKeys.downloads()],
  );

  const zipActionBusy =
    loading || uploadCustomZip.isPending || deleteCustomZip.isPending;

  const handleUploadCustomZip = async (file) => {
    if (!file) return;
    try {
      const uploaded = await uploadCustomZip.mutateAsync({ file });
      const uploadedName = uploaded?.filename || file.name;
      setFormData((previous) => ({
        ...previous,
        server_zip_path: uploadedName,
      }));
      addToast(
        uploaded?.message || `Uploaded custom install ZIP "${uploadedName}".`,
        "success",
      );
    } catch (error) {
      if (error?.name === "AbortError") return;
      if (error?.status === 409) {
        const confirmed = await confirmAction(
          `A custom install ZIP named "${file.name}" already exists. Overwrite it?`,
        );
        if (!confirmed) return;
        try {
          const replaced = await uploadCustomZip.mutateAsync({
            file,
            overwrite: true,
          });
          const uploadedName = replaced?.filename || file.name;
          setFormData((previous) => ({
            ...previous,
            server_zip_path: uploadedName,
          }));
          addToast(
            replaced?.message ||
              `Uploaded custom install ZIP "${uploadedName}".`,
            "success",
          );
        } catch (retryError) {
          if (retryError?.name !== "AbortError") {
            addToast(
              retryError?.message || "Failed to upload custom install ZIP.",
              "error",
            );
          }
        }
        return;
      }
      addToast(
        error?.message || "Failed to upload custom install ZIP.",
        "error",
      );
    }
  };

  const handleUploadCustomZips = async (files) => {
    for (const file of Array.from(files || []).filter(Boolean)) {
      await handleUploadCustomZip(file);
    }
  };

  const handleDeleteCustomZip = async (filename) => {
    const confirmed = await confirmAction(
      `Delete custom install ZIP "${filename}"? This cannot be undone.`,
    );
    if (!confirmed) return;
    try {
      await deleteCustomZip.mutateAsync(filename);
      setFormData((previous) =>
        previous.server_zip_path === filename
          ? { ...previous, server_zip_path: "" }
          : previous,
      );
      addToast(`Deleted custom install ZIP "${filename}".`, "success");
    } catch (error) {
      if (error?.name !== "AbortError") {
        addToast(
          error?.message || "Failed to delete custom install ZIP.",
          "error",
        );
      }
    }
  };

  const handleRefreshDownloads = async () => {
    const result = await downloadsQuery.refetch();
    if (result.error) {
      addToast(
        result.error.message || "Failed to refresh custom ZIPs.",
        "error",
      );
    }
  };

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
      ...(name === "server_version" && value !== "CUSTOM"
        ? { server_zip_path: "" }
        : {}),
    }));
  };
  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;
    const serverName = formData.server_name.trim();
    if (!serverName) {
      addToast("Server name is required", "error");
      return;
    }
    if (formData.server_version === "SPECIFIC" && !specificVersion.trim()) {
      addToast("Please enter a specific version number.", "error");
      return;
    }
    if (
      formData.server_version === "CUSTOM" &&
      !formData.server_zip_path.trim()
    ) {
      addToast("Please select a custom ZIP file.", "error");
      return;
    }
    await installation.submit({
      ...formData,
      server_name: serverName,
      server_zip_path:
        formData.server_version === "CUSTOM" ? formData.server_zip_path : "",
      server_version:
        formData.server_version === "SPECIFIC"
          ? specificVersion.trim()
          : formData.server_version,
    });
  };
  return (
    <div className="container">
      <div className="header">
        <h1>Install New Server</h1>
      </div>

      <div className="server-install-card">
        <form onSubmit={handleSubmit} className="server-install-form">
          <div className="server-install-field">
            <label className="form-label" htmlFor="server_name">
              Server Name
            </label>
            <input
              type="text"
              id="server_name"
              name="server_name"
              className="form-input"
              value={formData.server_name}
              onChange={handleChange}
              placeholder="MyBedrockServer"
              required
              pattern="^[a-zA-Z0-9_\-]+$"
              title="Letters, numbers, underscores, and hyphens only."
              disabled={loading}
            />
            <small className="muted-text">
              Unique name for the server instance.
            </small>
          </div>

          <div className="server-install-field">
            <label className="form-label" htmlFor="server_version">
              Server Version
            </label>
            <select
              id="server_version"
              name="server_version"
              className="form-input"
              value={formData.server_version}
              onChange={handleChange}
              disabled={loading}
            >
              <option value="LATEST">LATEST (Stable)</option>
              <option value="PREVIEW">PREVIEW (Beta)</option>
              <option value="CUSTOM">CUSTOM (Use uploaded ZIP)</option>
              <option value="SPECIFIC">
                SPECIFIC VERSION (Enter manually)
              </option>
            </select>
          </div>

          {formData.server_version === "SPECIFIC" && (
            <div className="server-install-subpanel">
              <label className="form-label" htmlFor="specificVersion">
                Enter Version Number
              </label>
              <input
                type="text"
                id="specificVersion"
                className="form-input"
                value={specificVersion}
                onChange={(e) => setSpecificVersion(e.target.value)}
                placeholder="e.g., 1.21.114.1 or 1.21.130.22-preview"
                required
                disabled={loading}
              />
              <small className="muted-text">
                Must be a valid version number available from Mojang.
              </small>
            </div>
          )}

          {formData.server_version === "CUSTOM" && (
            <div className="server-install-subpanel">
              {canUploadCustomZip && (
                <FileUploadDropzone
                  id="custom-zip-upload-input"
                  compact
                  title="Upload Custom Install ZIP"
                  description="Drag and drop Bedrock server .zip archives here, or choose one or more from your device."
                  uploadingDescription="Uploading and validating ZIP archive…"
                  buttonLabel="Upload ZIP"
                  inputLabel="Upload custom install ZIP"
                  accept=".zip"
                  multiple
                  uploading={uploadCustomZip.isPending}
                  disabled={zipActionBusy}
                  onFilesSelect={handleUploadCustomZips}
                  onInvalidFile={(file) =>
                    addToast(
                      `Unsupported file "${file.name}". Please select a .zip archive.`,
                      "error",
                    )
                  }
                />
              )}

              <div className="server-install-zip-header">
                <label className="form-label" htmlFor="server_zip_path">
                  Select Custom ZIP
                </label>
                <button
                  type="button"
                  className="action-button secondary server-install-zip-refresh"
                  onClick={handleRefreshDownloads}
                  disabled={downloadsQuery.isFetching || zipActionBusy}
                  aria-label="Refresh custom ZIP list"
                >
                  <RefreshCw
                    size={14}
                    className={downloadsQuery.isFetching ? "spin" : ""}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>

              {customZips.length > 0 ? (
                <>
                  <select
                    id="server_zip_path"
                    name="server_zip_path"
                    className="form-input"
                    value={formData.server_zip_path}
                    onChange={handleChange}
                    required
                    disabled={zipActionBusy}
                  >
                    <option value="">-- Select ZIP File --</option>
                    {customZips.map((zip) => (
                      <option key={zip.filename} value={zip.filename}>
                        {formatCustomZipOption(zip)}
                      </option>
                    ))}
                  </select>

                  <ul
                    className="server-install-zip-list"
                    aria-label="Available custom install ZIPs"
                  >
                    {customZips.map((zip) => {
                      const isSelected =
                        formData.server_zip_path === zip.filename;
                      return (
                        <li
                          key={zip.filename}
                          className={`server-install-zip-item${isSelected ? " is-selected" : ""}`}
                        >
                          <button
                            type="button"
                            className="server-install-zip-select"
                            onClick={() =>
                              setFormData((previous) => ({
                                ...previous,
                                server_zip_path: zip.filename,
                              }))
                            }
                            disabled={zipActionBusy}
                            aria-pressed={isSelected}
                          >
                            <FileArchive
                              size={15}
                              className="server-install-zip-icon"
                              aria-hidden="true"
                            />
                            <span className="server-install-zip-details">
                              <span className="server-install-zip-name">
                                {zip.filename}
                              </span>
                              {(zip.detected_version ||
                                typeof zip.size_bytes === "number" ||
                                zip.modified_at) && (
                                <span className="server-install-zip-meta">
                                  {zip.detected_version && (
                                    <span>v{zip.detected_version}</span>
                                  )}
                                  {typeof zip.size_bytes === "number" && (
                                    <span>
                                      {formatByteValue(zip.size_bytes)}
                                    </span>
                                  )}
                                  {zip.modified_at && (
                                    <Timestamp value={zip.modified_at} />
                                  )}
                                </span>
                              )}
                            </span>
                          </button>
                          {canDeleteCustomZip && (
                            <button
                              type="button"
                              className="action-button danger-button server-install-zip-delete"
                              onClick={() =>
                                handleDeleteCustomZip(zip.filename)
                              }
                              disabled={zipActionBusy}
                              aria-label={`Delete ${zip.filename}`}
                              title={`Delete ${zip.filename}`}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <div className="server-install-danger-note">
                  No custom ZIP files found in <code>downloads/custom/</code>.
                  {canUploadCustomZip
                    ? " Upload one above to install a custom build."
                    : " Please upload one first."}
                </div>
              )}
            </div>
          )}

          <div className="server-install-field">
            <ToggleSwitch
              className="form-label server-install-checkbox"
              checked={formData.overwrite}
              disabled={loading}
              label="Overwrite existing server if name conflicts?"
              onChange={(checked) =>
                setFormData((prev) => ({ ...prev, overwrite: checked }))
              }
            />
          </div>

          <button
            type="submit"
            className="action-button primary-button server-install-submit"
            disabled={zipActionBusy}
          >
            {loading ? (
              <RefreshCw className="spin" size={20} aria-hidden="true" />
            ) : (
              <PlusSquare size={20} aria-hidden="true" />
            )}
            {loading ? "Installing..." : "Install Server"}
          </button>
        </form>
      </div>
    </div>
  );
};
export default ServerInstall;
