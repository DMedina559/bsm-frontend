import React from "react";
import { logger } from "../utils/logger";

export default class ErrorBoundary extends React.Component {
  state = {
    failed: false,
  };
  static getDerivedStateFromError() {
    return {
      failed: true,
    };
  }
  componentDidCatch(error, info) {
    logger.error("[ErrorBoundary] Uncaught UI error:", error, {
      componentStack: info?.componentStack,
    });
  }
  render() {
    if (this.state.failed)
      return (
        <div className="container error-page" role="alert">
          <h1>This workspace could not be opened</h1>
          <p>
            Reload the interface to try again. If the problem continues, review
            the manager logs.
          </p>
          <button
            type="button"
            className="action-button primary-button"
            onClick={() => window.location.reload()}
          >
            Reload interface
          </button>
        </div>
      );
    return this.props.children;
  }
}
