import { usePublicQuery, useSensitiveMutation } from "../app/publicRequests";
import { callOperation } from "../api/operations";
import AuthBrand from "../components/AuthBrand";
import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useToast } from "../contexts/ToastContext";

const Register = () => {
  const { token = "" } = useParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const tokenQuery = usePublicQuery(
    ["registration", token],
    ({ signal }) =>
      callOperation("validate_registration_token", { path: { token }, signal }),
    { enabled: Boolean(token), staleTime: 0 },
  );
  const tokenValid = tokenQuery.isSuccess
    ? true
    : tokenQuery.isError
      ? false
      : null;
  const write = useSensitiveMutation(`register:${token}`, (body, { signal }) =>
    callOperation("register_user", { path: { token }, body, signal }),
  );
  const loading = write.isPending;
  const { addToast } = useToast();
  const navigate = useNavigate();
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    const trimmedUsername = username.trim();
    if (!trimmedUsername || !password || !confirmPassword) {
      addToast("All fields are required", "error");
      return;
    }
    if (trimmedUsername.length < 3) {
      addToast("Username must be at least 3 characters.", "error");
      return;
    }
    if (password.length < 8) {
      addToast("Password must be at least 8 characters.", "error");
      return;
    }
    if (password !== confirmPassword) {
      addToast("Passwords do not match", "error");
      return;
    }
    if (!token || !tokenValid) {
      addToast("Invalid registration link.", "error");
      return;
    }
    try {
      await write.mutateAsync({ username: trimmedUsername, password });
      addToast("Registration successful! Please login.", "success");
      navigate("/login");
    } catch (error) {
      if (error.name === "AbortError") return;
      addToast(error.message || "Registration failed.", "error");
    }
  };
  if (!token) {
    return (
      <div
        className="container auth-page"
        style={{
          marginTop: "calc(100px * var(--bsm-spacing-scale))",
          textAlign: "center",
        }}
      >
        <div className="message-box message-error" role="alert">
          Invalid registration link. Token is missing.
        </div>
      </div>
    );
  }
  if (tokenValid === false) {
    return (
      <div
        className="container auth-page"
        style={{
          marginTop: "calc(100px * var(--bsm-spacing-scale))",
          textAlign: "center",
        }}
      >
        <div className="message-box message-error" role="alert">
          Invalid or expired registration link.
        </div>
      </div>
    );
  }
  if (tokenValid === null) {
    return (
      <div
        className="container auth-page"
        style={{
          marginTop: "calc(100px * var(--bsm-spacing-scale))",
          textAlign: "center",
        }}
      >
        <div
          className="spinner"
          style={{
            display: "inline-block",
            marginRight: "calc(10px * var(--bsm-spacing-scale))",
          }}
        ></div>{" "}
        Checking registration link...
      </div>
    );
  }
  return (
    <div
      className="container auth-page"
      style={{
        maxWidth: "400px",
        marginTop: "calc(100px * var(--bsm-spacing-scale))",
      }}
    >
      <AuthBrand />
      <p className="form-help-text">
        Use at least 8 characters. Spaces and memorable passphrases are welcome.
      </p>
      <div className="header">
        <h1>Register</h1>
      </div>

      <form onSubmit={handleSubmit} className="form-group">
        <div
          style={{
            marginBottom: "calc(15px * var(--bsm-spacing-scale))",
          }}
        >
          <label className="form-label" htmlFor="username">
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

        <div
          style={{
            marginBottom: "calc(15px * var(--bsm-spacing-scale))",
          }}
        >
          <label className="form-label" htmlFor="password">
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
        </div>

        <div
          style={{
            marginBottom: "calc(20px * var(--bsm-spacing-scale))",
          }}
        >
          <label className="form-label" htmlFor="confirmPassword">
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

        <button
          type="submit"
          className="action-button"
          disabled={loading}
          style={{
            width: "100%",
            justifyContent: "center",
          }}
        >
          {loading ? "Registering..." : "Register"}
        </button>
      </form>
    </div>
  );
};
export default Register;
