import { useResourceQuery } from "../app/resourceQueries";
import { useServerInstallation } from "../features/servers/useServerInstallation";
import React, { useState, useCallback } from "react";
import { useToast } from "../contexts/ToastContext";
import { useServer } from "../contexts/ServerContext";
import { useNavigate } from "react-router-dom";
import { PlusSquare, RefreshCw } from "lucide-react";
import "../styles/server-forms.css";
const ServerInstall = () => {
  const { addToast } = useToast();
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
              <label className="form-label" htmlFor="server_zip_path">
                Select Custom ZIP
              </label>
              {customZips.length > 0 ? (
                <select
                  id="server_zip_path"
                  name="server_zip_path"
                  className="form-input"
                  value={formData.server_zip_path}
                  onChange={handleChange}
                  required
                  disabled={loading}
                >
                  <option value="">-- Select ZIP File --</option>
                  {customZips.map((zip) => (
                    <option key={zip} value={zip}>
                      {zip}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="server-install-danger-note">
                  No custom ZIP files found in <code>downloads/custom/</code>.
                  Please upload one first.
                </div>
              )}
            </div>
          )}

          <div className="server-install-field">
            <label className="form-label server-install-checkbox">
              <input
                type="checkbox"
                name="overwrite"
                checked={formData.overwrite}
                onChange={handleChange}
                disabled={loading}
              />
              Overwrite existing server if name conflicts?
            </label>
          </div>

          <button
            type="submit"
            className="action-button primary-button server-install-submit"
            disabled={loading}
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
