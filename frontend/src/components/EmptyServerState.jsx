import React from "react";

export default function EmptyServerState({
  message = "Please select a server.",
}) {
  return (
    <div className="container">
      <div className="message-box message-warning" role="status">
        {message}
      </div>
    </div>
  );
}
