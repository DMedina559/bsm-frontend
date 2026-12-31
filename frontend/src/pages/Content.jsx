import { captureStateRequest } from "../app/applicationState";
import { trackCommandResult } from "../app/commandTracking";
import { callOperation } from "../api/operations";
import { queryKeys } from "../app/queryKeys";
import QueryStatus from "../components/QueryStatus";
import { useResourceQuery, useResourceMutation } from "../app/resourceQueries";
import EmptyServerState from "../components/EmptyServerState";
import FileUploadDropzone from "../components/FileUploadDropzone";
import Timestamp from "../components/Timestamp";
import { LoadingState, SearchInput, ToggleSwitch } from "../components/ui";
import { useDialog } from "../contexts/DialogContext";
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useServer } from "../contexts/ServerContext";
import { useToast } from "../contexts/ToastContext";
import { useMetricFormat } from "../app/useMetricFormat";
import { request } from "../api/transport";
import { triggerBlobDownload } from "../utils/download";
import {
  Download,
  Folder,
  HardDriveDownload,
  Layers,
  RefreshCcw,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import "./Content.css";

const Content = () => {
  const { confirmAction } = useDialog();
  const { selectedServer } = useServer();
  const { bytes: formatBytes } = useMetricFormat();
  const [activeTab, setActiveTab] = useState("worlds");
  const [fileSearch, setFileSearch] = useState("");
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [stopStartServer, setStopStartServer] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);

  const contentQuery = useResourceQuery(
    "content",
    activeTab === "worlds" ? "worlds" : "addons",
    { enabled: Boolean(selectedServer) },
  );
  const items = useMemo(
    () =>
      (contentQuery.data ?? []).map((item) => ({
        ...item,
        type: activeTab,
      })),
    [contentQuery.data, activeTab],
  );
  const filteredItems = useMemo(() => {
    const query = fileSearch.trim().toLowerCase();
    if (!query) return items;
    return items.filter((item) =>
      (item.name || "").toLowerCase().includes(query),
    );
  }, [items, fileSearch]);
  const validSelectedAddons = useMemo(() => {
    if (activeTab !== "addons") return [];
    const available = new Set(items.map((item) => item.name));
    return selectedAddons.filter((name) => available.has(name));
  }, [activeTab, items, selectedAddons]);
  const allVisibleAddonsSelected =
    activeTab === "addons" &&
    filteredItems.length > 0 &&
    filteredItems.every((item) => validSelectedAddons.includes(item.name));
  const loading = contentQuery.isFetching;
  const isUploadEnabled = true;

  const { addToast } = useToast();
  const write = useResourceMutation(
    ({ id, options }, { session }) =>
      callOperation(id, { ...options, session }),
    [
      queryKeys.content(),
      queryKeys.servers(),
      queryKeys.serverAddons(selectedServer),
    ],
  );
  /** @type {typeof callOperation} */
  const writeOperation = (id, ...args) =>
    write.mutateAsync({ id, options: args[0] });

  const upload = useResourceMutation(
    async (body, { session, signal }) => {
      const ticket = captureStateRequest(signal);
      const result = await request("/api/v1/content/upload", {
        method: "POST",
        body,
        session,
        signal,
        timeout: 0,
      });
      return trackCommandResult(result, {
        ticket,
        kind: "upload",
        affectedKeys: [queryKeys.content()],
      });
    },
    [queryKeys.content()],
  );
  const actionLoading =
    write.isPending || upload.isPending || Boolean(uploadProgress);

  const fetchItems = async () => {
    const result = await contentQuery.refetch();
    if (result.error) addToast(result.error.message, "error");
    return result.isSuccess;
  };
  const handleRefresh = async () => {
    const success = await fetchItems();
    if (success) {
      addToast(
        `${activeTab === "worlds" ? "Worlds" : "Addons"} list refreshed`,
        "success",
      );
    }
  };
  const toggleAddonSelection = (filename) => {
    setSelectedAddons((prev) =>
      prev.includes(filename)
        ? prev.filter((name) => name !== filename)
        : [...prev, filename],
    );
  };
  const toggleSelectAllVisibleAddons = () => {
    const visibleNames = filteredItems.map((item) => item.name);
    if (allVisibleAddonsSelected) {
      const visibleSet = new Set(visibleNames);
      setSelectedAddons((prev) => prev.filter((name) => !visibleSet.has(name)));
    } else {
      setSelectedAddons((prev) =>
        Array.from(new Set([...prev, ...visibleNames])),
      );
    }
  };
  const handleInstall = async (item) => {
    const restartNotice =
      activeTab === "worlds" || stopStartServer ? " Server will restart." : "";
    if (
      !(await confirmAction(
        `Install ${item.name} to server ${selectedServer}?${restartNotice}`,
      ))
    )
      return;

    try {
      if (activeTab === "worlds") {
        await writeOperation("install_world", {
          path: { server_name: selectedServer },
          body: { filename: item.name },
        });
      } else {
        await writeOperation("install_addon", {
          path: { server_name: selectedServer },
          body: {
            files: [item.name],
            stop_start_server: stopStartServer,
          },
        });
      }
      addToast(`Installation of ${item.name} started.`, "success");
    } catch (error) {
      addToast(error.message || "Installation failed.", "error");
    }
  };
  const handleBatchInstallAddons = async () => {
    if (validSelectedAddons.length === 0) return;
    const count = validSelectedAddons.length;
    const restartNotice = stopStartServer ? " Server will restart." : "";
    if (
      !(await confirmAction(
        `Install ${count} selected addon${count === 1 ? "" : "s"} to server ${selectedServer}?${restartNotice}`,
      ))
    )
      return;

    try {
      await writeOperation("install_addon", {
        path: { server_name: selectedServer },
        body: {
          files: validSelectedAddons,
          stop_start_server: stopStartServer,
        },
      });
      setSelectedAddons([]);
      addToast(
        `Installation of ${count} addon${count === 1 ? "" : "s"} started.`,
        "success",
      );
    } catch (error) {
      addToast(error.message || "Installation failed.", "error");
    }
  };
  const handleDownloadContent = async (item) => {
    try {
      const blob = await callOperation("download_content_file", {
        path: {
          category: activeTab === "worlds" ? "worlds" : "addons",
          filename: item.name,
        },
        responseType: "blob",
        timeout: 0,
      });
      if (blob) {
        triggerBlobDownload(blob, item.name);
      }
    } catch (error) {
      addToast(error.message || "Download failed.", "error");
    }
  };
  const handleDeleteContent = async (item) => {
    if (
      !(await confirmAction(
        `Delete ${item.name} from ${activeTab}? This cannot be undone.`,
      ))
    )
      return;

    try {
      await writeOperation("delete_content_file", {
        path: {
          category: activeTab === "worlds" ? "worlds" : "addons",
          filename: item.name,
        },
      });
      addToast(`Deleted ${item.name}.`, "success");
    } catch (error) {
      addToast(error.message || "Delete failed.", "error");
    }
  };
  const handleResetWorld = async () => {
    if (
      !(await confirmAction(
        `Are you sure you want to RESET the world for ${selectedServer}? This will DELETE the current active world directory. This cannot be undone!`,
      ))
    )
      return;

    try {
      await writeOperation("reset_world", {
        path: { server_name: selectedServer },
      });
      addToast(`World reset initiated for ${selectedServer}.`, "success");
    } catch (error) {
      addToast(error.message || "World reset failed.", "error");
    }
  };
  const handleExportWorld = async () => {
    try {
      await writeOperation("export_world", {
        path: { server_name: selectedServer },
      });
      addToast(`World export initiated for ${selectedServer}.`, "success");
    } catch (error) {
      addToast(error.message || "World export failed.", "error");
    }
  };

  const uploadFiles = async (files) => {
    const fileList = Array.from(files || []).filter(Boolean);
    if (!fileList.length) return;
    const type = activeTab === "worlds" ? "world" : "addon";
    let succeeded = 0;
    let started = 0;
    const failures = [];
    try {
      for (let i = 0; i < fileList.length; i += 1) {
        const file = fileList[i];
        setUploadProgress(
          fileList.length > 1
            ? `Uploading ${i + 1} of ${fileList.length}: ${file.name}…`
            : `Uploading ${file.name}…`,
        );
        const formData = new FormData();
        formData.append("file", file);
        formData.append("type", type);
        try {
          const data = await upload.mutateAsync(formData);
          if (data && data.status === "success") {
            succeeded += 1;
          } else if (data?.task_id) {
            started += 1;
          } else {
            failures.push(`${file.name}: ${data?.message || "Unknown error"}`);
          }
        } catch (error) {
          failures.push(`${file.name}: ${error?.message || "Upload failed."}`);
        }
      }
    } finally {
      setUploadProgress(null);
    }
    if (fileList.length === 1) {
      if (succeeded === 1) addToast("Upload successful.", "success");
      else if (started === 1) addToast("Upload started.", "info");
      else if (failures.length) addToast(failures[0], "error");
      return;
    }
    if (succeeded > 0) {
      addToast(
        `Uploaded ${succeeded} of ${fileList.length} files.`,
        failures.length ? "warning" : "success",
      );
    } else if (started > 0) {
      addToast(`Started upload for ${started} files.`, "info");
    }
    for (const message of failures) {
      addToast(`Upload failed — ${message}`, "error");
    }
  };

  if (!selectedServer) {
    return <EmptyServerState message="Please select a server." />;
  }

  return (
    <div className="container content-page">
      <QueryStatus query={contentQuery} />
      <div className="header">
        <h1>Content Management: {selectedServer}</h1>
        <div className="header-actions">
          <button
            className="action-button secondary"
            onClick={handleRefresh}
            disabled={loading || actionLoading}
            type="button"
          >
            <RefreshCw
              size={16}
              className={loading ? "spin" : ""}
              aria-hidden="true"
            />
            Refresh
          </button>
          <Link
            to="/installed-addons"
            className={`action-button ${activeTab === "addons" ? "primary-button" : "secondary"}`}
          >
            <Settings size={16} aria-hidden="true" /> Manage Installed Addons
          </Link>
          {activeTab === "worlds" && (
            <>
              <button
                className="action-button secondary"
                onClick={handleExportWorld}
                disabled={actionLoading}
                title="Export active world to content/worlds"
                type="button"
              >
                <Download size={16} aria-hidden="true" /> Export World
              </button>
              <button
                className="action-button danger-button"
                onClick={handleResetWorld}
                disabled={actionLoading}
                title="Delete current world and generate new one"
                type="button"
              >
                <RefreshCcw size={16} aria-hidden="true" /> Reset World
              </button>
            </>
          )}
        </div>
      </div>

      <div className="tabs">
        <button
          className={`tab-button ${activeTab === "worlds" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("worlds");
            setFileSearch("");
            setSelectedAddons([]);
          }}
          type="button"
          aria-pressed={activeTab === "worlds"}
        >
          Worlds
        </button>
        <button
          className={`tab-button ${activeTab === "addons" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("addons");
            setFileSearch("");
            setSelectedAddons([]);
          }}
          type="button"
          aria-pressed={activeTab === "addons"}
        >
          Addons
        </button>
      </div>

      <div className="tab-content">
        {isUploadEnabled && (
          <FileUploadDropzone
            id="content-upload-input"
            className="content-upload-dropzone"
            title={`Upload ${
              activeTab === "worlds"
                ? "Worlds (.mcworld)"
                : "Addons (.mcpack, .mcaddon)"
            }`}
            description="Drag and drop files here, or choose one or more from your device. Uploaded files appear in the library below."
            uploadingDescription={uploadProgress || "Uploading files…"}
            inputLabel="Upload world or addon"
            accept={activeTab === "worlds" ? ".mcworld" : ".mcpack,.mcaddon"}
            multiple
            uploading={upload.isPending || Boolean(uploadProgress)}
            disabled={actionLoading}
            onFilesSelect={uploadFiles}
            onInvalidFile={(file) =>
              addToast(
                `Unsupported file "${file.name}". Expected ${
                  activeTab === "worlds" ? ".mcworld" : ".mcpack or .mcaddon"
                }.`,
                "error",
              )
            }
          />
        )}

        <div className="content-library-card">
          <div className="content-library-toolbar">
            <div className="content-library-meta">
              <h2>
                {activeTab === "worlds" ? "World Imports" : "Addon Imports"}
              </h2>
              <span className="content-count-pill">
                {fileSearch.trim()
                  ? `${filteredItems.length} of ${items.length}`
                  : `${items.length} ${items.length === 1 ? "file" : "files"}`}
              </span>
            </div>
            <SearchInput
              value={fileSearch}
              onChange={setFileSearch}
              placeholder={`Filter ${activeTab}…`}
              ariaLabel={`Filter ${activeTab} files`}
              clearLabel="Clear file filter"
            />
          </div>

          {activeTab === "addons" && (
            <div className="content-batch-bar">
              <ToggleSwitch
                className="content-restart-toggle"
                checked={stopStartServer}
                disabled={actionLoading}
                label="Stop and restart server"
                onChange={(checked) => setStopStartServer(checked)}
              />
              {validSelectedAddons.length > 0 && (
                <div className="content-batch-actions">
                  <span className="content-count-pill">
                    {validSelectedAddons.length} selected
                  </span>
                  <button
                    type="button"
                    className="action-button primary-button content-row-action"
                    onClick={handleBatchInstallAddons}
                    disabled={actionLoading}
                  >
                    <HardDriveDownload size={14} aria-hidden="true" /> Install
                    Selected ({validSelectedAddons.length})
                  </button>
                  <button
                    type="button"
                    className="action-button secondary content-row-action"
                    onClick={() => setSelectedAddons([])}
                    disabled={actionLoading}
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>
          )}

          {loading && items.length === 0 ? (
            <LoadingState label="Loading available content…" />
          ) : (
            <div className="table-responsive-wrapper content-library-table-wrapper">
              <table className="server-table responsive-card-table content-library-table">
                <thead>
                  <tr>
                    {activeTab === "addons" && (
                      <th className="content-select-col">
                        <input
                          type="checkbox"
                          checked={allVisibleAddonsSelected}
                          onChange={toggleSelectAllVisibleAddons}
                          disabled={filteredItems.length === 0 || actionLoading}
                          aria-label="Select all visible addons"
                        />
                      </th>
                    )}
                    <th>File Name</th>
                    <th className="actions-column">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItems.length > 0 ? (
                    filteredItems.map((item) => (
                      <tr key={item.uuid ?? item.name}>
                        {activeTab === "addons" && (
                          <td
                            className="content-select-col"
                            data-label="Select"
                          >
                            <input
                              type="checkbox"
                              checked={validSelectedAddons.includes(item.name)}
                              onChange={() => toggleAddonSelection(item.name)}
                              disabled={actionLoading}
                              aria-label={`Select ${item.name}`}
                            />
                          </td>
                        )}
                        <td data-label="File Name">
                          <div className="content-file-cell">
                            {activeTab === "worlds" ? (
                              <Folder
                                size={16}
                                className="content-file-icon"
                                aria-hidden="true"
                              />
                            ) : (
                              <Layers
                                size={16}
                                className="content-file-icon"
                                aria-hidden="true"
                              />
                            )}
                            <div className="content-file-details">
                              <span
                                title={item.name}
                                className="content-file-name"
                              >
                                {item.name}
                              </span>
                              {(typeof item.size_bytes === "number" ||
                                item.modified_at) && (
                                <span className="content-file-meta">
                                  {typeof item.size_bytes === "number" && (
                                    <span>{formatBytes(item.size_bytes)}</span>
                                  )}
                                  {item.modified_at && (
                                    <Timestamp value={item.modified_at} />
                                  )}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="actions-column">
                          <div className="table-actions table-actions-right">
                            <button
                              className="action-button primary-button content-row-action"
                              onClick={() => handleInstall(item)}
                              title={`Install ${item.name} to ${selectedServer}`}
                              aria-label={`Install ${item.name} to ${selectedServer}`}
                              disabled={actionLoading}
                              type="button"
                            >
                              <HardDriveDownload size={14} aria-hidden="true" />{" "}
                              Install
                            </button>
                            <button
                              className="action-button secondary content-row-action"
                              onClick={() => handleDownloadContent(item)}
                              title={`Download ${item.name}`}
                              aria-label={`Download ${item.name}`}
                              disabled={actionLoading}
                              type="button"
                            >
                              <Download size={14} aria-hidden="true" /> Download
                            </button>
                            <button
                              className="action-button danger-button content-row-action"
                              onClick={() => handleDeleteContent(item)}
                              title={`Delete ${item.name}`}
                              aria-label={`Delete ${item.name}`}
                              disabled={actionLoading}
                              type="button"
                            >
                              <Trash2 size={14} aria-hidden="true" /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr className="no-servers-row">
                      <td
                        colSpan={activeTab === "addons" ? 3 : 2}
                        className="content-empty-cell"
                      >
                        <div className="content-empty-inner">
                          {items.length > 0 ? (
                            <>
                              <span>
                                No {activeTab} match &ldquo;{fileSearch.trim()}
                                &rdquo;.
                              </span>
                              <button
                                type="button"
                                className="action-button secondary content-row-action"
                                onClick={() => setFileSearch("")}
                              >
                                Clear filter
                              </button>
                            </>
                          ) : (
                            <span>
                              No available {activeTab} found in imports
                              directory.
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
export default Content;
