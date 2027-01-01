import { getAuthenticationMode, setCredentials } from "../app/connection";
import AuthBrand from "../components/AuthBrand";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { callOperation } from "../api/operations";
import { useSensitiveMutation } from "../app/publicRequests";
const Setup = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(null);
  const write = useSensitiveMutation("setup", (body, { signal }) =>
    callOperation("create_first_user", { body, signal }),
  );
  const loading = write.isPending;
  const navigate = useNavigate();
  const { checkUser } = useAuth();
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password || !confirmPassword) {
      setError("All fields are required");
      return;
    }
    if (trimmedUsername.length < 3) {
      setError("Username must be at least 3 characters");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    try {
      const result = await write.mutateAsync({
        username: trimmedUsername,
        password,
      });
      if (getAuthenticationMode() === "bearer" && result?.access_token)
        setCredentials(result.access_token);
      // Setup successful
      // Refresh auth state since the backend logs us in
      await checkUser();
      // Redirect to dashboard or login
      navigate("/");
    } catch (error) {
      if (error.name === "AbortError") return;
      setError(error.message || "An error occurred during setup.");
    }
  };
  return (
    <div className="container auth-page auth-page-wide">
      <AuthBrand />
      <div className="header auth-header">
        <h1 className="auth-title">Setup Bedrock Server Manager</h1>
        <p className="help-text">
          Create your administrator account to get started.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="form-group auth-form">
        <div className="auth-field">
          <label htmlFor="username" className="form-label">
            Username
          </label>
          <input
            type="text"
            id="username"
            className="form-input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            minLength={3}
            autoComplete="username"
            disabled={loading}
          />
        </div>
        <div className="auth-field">
          <label htmlFor="password" className="form-label">
            Password
          </label>
          <input
            type="password"
            minLength={8}
            maxLength={1024}
            id="password"
            className="form-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="new-password"
            disabled={loading}
          />
          <p className="form-help-text">
            Use at least 8 characters. Spaces and memorable passphrases are
            welcome.
          </p>
        </div>
        <div className="auth-field">
          <label htmlFor="confirmPassword" className="form-label">
            Confirm Password
          </label>
          <input
            type="password"
            minLength={8}
            maxLength={1024}
            id="confirmPassword"
            className="form-input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            autoComplete="new-password"
            disabled={loading}
          />
        </div>

        {error && (
          <div className="message-box message-error" role="alert">
            {error}
          </div>
        )}

        <button
          type="submit"
          className="action-button primary-button auth-submit"
          disabled={loading}
        >
          {loading ? "Creating Account..." : "Create Account"}
        </button>
      </form>
    </div>
  );
};
export default Setup;
