import React from "react";
import AuditLogPanel from "../components/diagnostics/AuditLogPanel";

const AuditLog = () => (
  <div className="container">
    <div className="header">
      <h1>Audit Log</h1>
    </div>
    <AuditLogPanel />
  </div>
);

export default AuditLog;
