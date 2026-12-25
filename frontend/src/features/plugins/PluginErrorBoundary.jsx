import { Component } from "react";
import { logger } from "../../utils/logger";

class ErrorBoundaryInner extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    logger.error("[DynamicPage] Plugin component crashed during render", {
      error: error?.message || String(error),
      componentStack: info?.componentStack,
    });
  }

  handleRetry = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="container">
          <div className="message message-error" role="alert">
            <strong>This plugin page encountered a rendering error.</strong>
            <p className="plugin-error-detail">
              {this.state.error?.message || "Unexpected component error."}
            </p>
            <button
              type="button"
              className="action-button secondary compact"
              onClick={this.handleRetry}
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function PluginErrorBoundary({ resetKey, onReset, children }) {
  return (
    <ErrorBoundaryInner key={resetKey} onReset={onReset}>
      {children}
    </ErrorBoundaryInner>
  );
}
