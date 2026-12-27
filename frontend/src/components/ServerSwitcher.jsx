import React from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronDown, LayoutGrid } from "lucide-react";
import ActionMenu from "./ActionMenu";
import { useServer } from "../contexts/ServerContext";

export default function ServerSwitcher() {
  const { servers = [], selectedServer, setSelectedServer } = useServer();
  const navigate = useNavigate();

  const currentServerObj = servers.find((s) => s.name === selectedServer);
  const currentStatus = String(
    currentServerObj?.status || "unknown",
  ).toLowerCase();

  if (!servers.length || !setSelectedServer) {
    return (
      <span className="workspace-server">
        {selectedServer || "No server selected"}
      </span>
    );
  }

  const items = servers.map((server) => {
    const status = String(server.status || "unknown").toLowerCase();
    const isRunning = status === "running";
    const isSelected = server.name === selectedServer;
    return {
      id: `server:${server.name}`,
      label: server.name,
      checked: isSelected,
      onClick: () => setSelectedServer(server.name),
      content: (
        <>
          <span
            className={`server-switcher-dot ${isRunning ? "is-running" : "is-stopped"}`}
            aria-hidden="true"
          />
          <span className="instance-option-name">{server.name}</span>
          {isSelected && <Check size={15} aria-hidden="true" />}
        </>
      ),
    };
  });

  items.push({
    id: "server:overview",
    label: "All Servers…",
    Icon: LayoutGrid,
    separatorBefore: true,
    onClick: () => navigate("/"),
  });

  return (
    <div className="workspace-server instance-switcher server-switcher">
      <ActionMenu
        label={`Active server: ${selectedServer || "No server selected"}`}
        triggerClassName="instance-switcher-trigger server-switcher-trigger"
        menuClassName="instance-switcher-menu"
        items={items}
      >
        <span
          className={`server-switcher-dot ${currentStatus === "running" ? "is-running" : "is-stopped"}`}
          aria-hidden="true"
        />
        <span className="instance-switcher-name">
          {selectedServer || "Select server"}
        </span>
        <ChevronDown size={14} aria-hidden="true" />
      </ActionMenu>
    </div>
  );
}
