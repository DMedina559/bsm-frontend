import { isValidElement, useEffect, useId, useRef } from "react";
import FileUploadDropzone from "../../../components/FileUploadDropzone";
import { keyedItems } from "../../../utils/keyedItems";
import { useToast } from "../../../contexts/ToastContext";
import { normalizeSelectOptions } from "../pluginSchema";
import { ALLOWED_INPUT_TYPES } from "../pluginRuntimeConstants";
import { PluginIcon } from "./icons";

function safeText(value) {
  if (
    value == null ||
    typeof value === "string" ||
    typeof value === "number" ||
    isValidElement(value)
  ) {
    return value;
  }
  if (typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function buttonVariantClass(variant) {
  switch (variant) {
    case "secondary":
      return "secondary";
    case "danger":
      return "danger-button";
    case "success":
      return "success-button";
    case "warning":
      return "warning-button";
    case "primary":
      return "primary-button";
    default:
      return "";
  }
}

function buildDescribedBy(inputId, helpText, error) {
  if (!inputId) return undefined;
  const ids = [];
  if (error) ids.push(`${inputId}-error`);
  if (helpText) ids.push(`${inputId}-help`);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

function renderFieldShell({
  inputId,
  label,
  helpText,
  error,
  required,
  children,
}) {
  if (!label && !helpText && !error) return children;
  return (
    <div className="plugin-field">
      {label && (
        <label htmlFor={inputId} className="form-label">
          {safeText(label)}
          {required && (
            <span className="plugin-required" aria-hidden="true">
              {" "}
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error && (
        <span
          id={inputId ? `${inputId}-error` : undefined}
          className="plugin-field-error"
          role="alert"
        >
          {safeText(error)}
        </span>
      )}
      {helpText && (
        <span
          id={inputId ? `${inputId}-help` : undefined}
          className="form-help-text"
        >
          {safeText(helpText)}
        </span>
      )}
    </div>
  );
}

export const formsComponents = {
  Button: ({
    label,
    ariaLabel,
    onClick,
    variant = "primary",
    icon,
    disabled = false,
    busy = false,
    compact = false,
    className = "",
  }) => (
    <button
      className={`action-button plugin-button ${buttonVariantClass(variant)} ${compact ? "compact" : ""} ${className}`.trim()}
      onClick={typeof onClick === "function" ? onClick : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-label={ariaLabel || undefined}
      type="button"
    >
      {icon && <PluginIcon name={icon} size={16} />}
      {safeText(label)}
    </button>
  ),
  Input: function PluginInput({
    id,
    name,
    label,
    ariaLabel,
    helpText,
    error,
    type = "text",
    value,
    onChange,
    placeholder,
    min,
    max,
    step,
    minLength,
    maxLength,
    pattern,
    required = false,
    autoComplete,
    className = "",
    readOnly = false,
    disabled = false,
  }) {
    const fallbackId = useId();
    const inputId = id || (label || helpText || error ? fallbackId : undefined);
    const safeType = ALLOWED_INPUT_TYPES.has(type) ? type : "text";
    const control = (
      <input
        id={inputId}
        name={name}
        aria-label={
          label
            ? undefined
            : ariaLabel || (name ? name.replace(/[_-]/g, " ") : undefined)
        }
        aria-invalid={error ? true : undefined}
        aria-describedby={buildDescribedBy(inputId, helpText, error)}
        type={safeType}
        value={value ?? ""}
        onChange={(event) =>
          typeof onChange === "function" && onChange(event.target.value)
        }
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        required={required}
        autoComplete={autoComplete}
        className={`form-input ${error ? "plugin-input-error" : ""} ${className}`.trim()}
        readOnly={readOnly}
        disabled={disabled}
      />
    );
    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
      required,
      children: control,
    });
  },
  Textarea: function PluginTextarea({
    id,
    name,
    label,
    ariaLabel,
    helpText,
    error,
    value,
    onChange,
    placeholder,
    rows = 4,
    minLength,
    maxLength,
    required = false,
    className = "",
    readOnly = false,
    disabled = false,
  }) {
    const fallbackId = useId();
    const inputId = id || (label || helpText || error ? fallbackId : undefined);
    const control = (
      <textarea
        id={inputId}
        name={name}
        aria-label={
          label
            ? undefined
            : ariaLabel || (name ? name.replace(/[_-]/g, " ") : undefined)
        }
        aria-invalid={error ? true : undefined}
        aria-describedby={buildDescribedBy(inputId, helpText, error)}
        value={value ?? ""}
        onChange={(event) =>
          typeof onChange === "function" && onChange(event.target.value)
        }
        placeholder={placeholder}
        rows={rows}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
        className={`form-input plugin-textarea ${error ? "plugin-input-error" : ""} ${className}`.trim()}
        readOnly={readOnly}
        disabled={disabled}
      />
    );
    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
      required,
      children: control,
    });
  },
  Slider: function PluginSlider({
    id,
    name,
    label,
    ariaLabel,
    helpText,
    error,
    unit = "",
    value,
    onChange,
    min = 0,
    max = 100,
    step = 1,
    required = false,
    disabled = false,
    className = "",
  }) {
    const fallbackId = useId();
    const inputId = id || (label || helpText || error ? fallbackId : undefined);
    const resolvedValue =
      value === undefined || value === null || value === "" ? min : value;
    const control = (
      <div className={`slider-container ${className}`.trim()}>
        <input
          id={inputId}
          name={name}
          aria-label={
            label
              ? undefined
              : ariaLabel || (name ? name.replace(/[_-]/g, " ") : undefined)
          }
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={buildDescribedBy(inputId, helpText, error)}
          type="range"
          min={min}
          max={max}
          step={step}
          value={resolvedValue}
          onChange={(event) =>
            typeof onChange === "function" &&
            onChange(Number(event.target.value))
          }
          disabled={disabled}
          className="slider-input"
        />
        <span className="slider-value-display">
          {resolvedValue}
          {unit}
        </span>
      </div>
    );
    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
      required,
      children: control,
    });
  },
  Select: function PluginSelect({
    value,
    onChange,
    options,
    placeholder,
    required = false,
    className = "",
    disabled = false,
    id,
    name,
    label,
    ariaLabel,
    helpText,
    error,
  }) {
    const fallbackId = useId();
    const inputId = id || (label || helpText || error ? fallbackId : undefined);
    const normalized = normalizeSelectOptions(options);
    const control = (
      <select
        id={inputId}
        name={name}
        aria-label={
          label
            ? undefined
            : ariaLabel || (name ? name.replace(/[_-]/g, " ") : undefined)
        }
        aria-invalid={error ? true : undefined}
        aria-describedby={buildDescribedBy(inputId, helpText, error)}
        value={value ?? ""}
        onChange={(event) =>
          typeof onChange === "function" && onChange(event.target.value)
        }
        required={required}
        className={`form-input ${error ? "plugin-input-error" : ""} ${className}`.trim()}
        disabled={disabled}
      >
        {placeholder && (
          <option value="" disabled={required}>
            {placeholder}
          </option>
        )}
        {keyedItems(normalized).map(({ item: opt, key }) => (
          <option key={key} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    );
    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
      required,
      children: control,
    });
  },
  Switch: function PluginSwitch({
    value,
    onChange,
    label,
    ariaLabel,
    helpText,
    error,
    name,
    required = false,
    className = "",
    disabled = false,
    id,
  }) {
    const fallbackId = useId();
    const inputId = id || fallbackId;
    const accessibleFallback =
      ariaLabel || (name ? name.replace(/[_-]/g, " ") : "Toggle");
    const switchControl = (
      <span className="switch">
        <input
          type="checkbox"
          role="switch"
          id={inputId}
          name={name}
          aria-label={label ? undefined : accessibleFallback}
          checked={Boolean(value)}
          onChange={(event) =>
            typeof onChange === "function" && onChange(event.target.checked)
          }
          required={required}
          aria-required={required || undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={buildDescribedBy(inputId, helpText, error)}
          disabled={disabled}
        />
        <span className="slider round" aria-hidden="true"></span>
      </span>
    );
    return (
      <div className="plugin-toggle-field">
        {label ? (
          <label
            className={`switch-wrapper ${className}`.trim()}
            htmlFor={inputId}
          >
            {switchControl}
            <span className="switch-label-text">
              {safeText(label)}
              {required && (
                <span className="plugin-required" aria-hidden="true">
                  {" "}
                  *
                </span>
              )}
            </span>
          </label>
        ) : (
          <div className={`switch-wrapper ${className}`.trim()}>
            {switchControl}
          </div>
        )}
        {error && (
          <span
            id={`${inputId}-error`}
            className="plugin-field-error"
            role="alert"
          >
            {safeText(error)}
          </span>
        )}
        {helpText && (
          <span id={`${inputId}-help`} className="form-help-text">
            {safeText(helpText)}
          </span>
        )}
      </div>
    );
  },
  Checkbox: function PluginCheckbox({
    value,
    onChange,
    label,
    ariaLabel,
    helpText,
    error,
    name,
    required = false,
    className = "",
    disabled = false,
    id,
  }) {
    const fallbackId = useId();
    const inputId = id || fallbackId;
    const accessibleFallback =
      ariaLabel || (name ? name.replace(/[_-]/g, " ") : "Checkbox");
    return (
      <div className="plugin-toggle-field">
        <label
          className={`checkbox-wrapper ${className}`.trim()}
          htmlFor={inputId}
        >
          <input
            type="checkbox"
            id={inputId}
            name={name}
            aria-label={label ? undefined : accessibleFallback}
            checked={Boolean(value)}
            onChange={(event) =>
              typeof onChange === "function" && onChange(event.target.checked)
            }
            required={required}
            aria-required={required || undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={buildDescribedBy(inputId, helpText, error)}
            disabled={disabled}
          />
          {label && (
            <span className="form-label-inline">
              {safeText(label)}
              {required && (
                <span className="plugin-required" aria-hidden="true">
                  {" "}
                  *
                </span>
              )}
            </span>
          )}
        </label>
        {error && (
          <span
            id={`${inputId}-error`}
            className="plugin-field-error"
            role="alert"
          >
            {safeText(error)}
          </span>
        )}
        {helpText && (
          <span id={`${inputId}-help`} className="form-help-text">
            {safeText(helpText)}
          </span>
        )}
      </div>
    );
  },
  FileUpload: function PluginFileUpload({
    id,
    name,
    label,
    ariaLabel,
    helpText,
    error,
    title,
    description,
    buttonLabel,
    accept,
    multiple = false,
    dropzone = false,
    required = false,
    value,
    onChange,
    disabled = false,
    className = "",
  }) {
    const fallbackId = useId();
    const inputId = id || fallbackId;
    const nativeInputRef = useRef(null);
    const toast = useToast();
    const selectedFiles = Array.isArray(value)
      ? value.filter((file) => file instanceof File)
      : value instanceof File
        ? [value]
        : [];

    useEffect(() => {
      if (selectedFiles.length === 0 && nativeInputRef.current) {
        nativeInputRef.current.value = "";
      }
    }, [selectedFiles.length]);

    const clearSelection = () => {
      if (nativeInputRef.current) {
        nativeInputRef.current.value = "";
      }
      if (typeof onChange === "function") {
        onChange(multiple ? [] : null);
      }
    };

    if (dropzone || title || description) {
      return (
        <div className={`plugin-file-upload ${className}`.trim()}>
          {label && (
            <span className="form-label" id={`${inputId}-label`}>
              {safeText(label)}
              {required && (
                <span className="plugin-required" aria-hidden="true">
                  {" "}
                  *
                </span>
              )}
            </span>
          )}
          <FileUploadDropzone
            id={inputId}
            name={name}
            title={title}
            description={description}
            buttonLabel={buttonLabel}
            inputLabel={
              ariaLabel ||
              (typeof label === "string" ? label : "") ||
              title ||
              (name ? name.replace(/[_-]/g, " ") : "Upload file")
            }
            ariaLabelledBy={
              label && !ariaLabel ? `${inputId}-label` : undefined
            }
            ariaInvalid={Boolean(error)}
            ariaDescribedBy={buildDescribedBy(inputId, helpText, error)}
            accept={accept}
            multiple={multiple}
            required={required}
            disabled={disabled}
            onInvalidFile={(file) => {
              toast?.addToast?.(
                `Unsupported file type: ${file?.name || "file"}${accept ? ` (allowed: ${accept})` : ""}`,
                "error",
              );
            }}
            onFileSelect={(file) =>
              typeof onChange === "function" && onChange(file)
            }
            onFilesSelect={(files) =>
              typeof onChange === "function" &&
              onChange(multiple ? files : (files[0] ?? null))
            }
          />
          {selectedFiles.length > 0 && (
            <div className="plugin-file-selected">
              <span>
                Selected: {selectedFiles.map((file) => file.name).join(", ")}
              </span>
              <button
                type="button"
                className="action-button secondary compact"
                onClick={clearSelection}
                disabled={disabled}
              >
                Clear
              </button>
            </div>
          )}
          {error && (
            <span
              id={`${inputId}-error`}
              className="plugin-field-error"
              role="alert"
            >
              {safeText(error)}
            </span>
          )}
          {helpText && (
            <span id={`${inputId}-help`} className="form-help-text">
              {safeText(helpText)}
            </span>
          )}
        </div>
      );
    }

    const control = (
      <div className="plugin-file-upload">
        <input
          ref={nativeInputRef}
          id={inputId}
          name={name}
          aria-label={
            label
              ? undefined
              : ariaLabel || (name ? name.replace(/[_-]/g, " ") : "Upload file")
          }
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={buildDescribedBy(inputId, helpText, error)}
          type="file"
          accept={accept}
          multiple={multiple}
          required={required}
          disabled={disabled}
          onChange={(event) => {
            const files = Array.from(event.target.files || []);
            if (!files.length) return;
            if (typeof onChange === "function") {
              onChange(multiple ? files : files[0]);
            }
          }}
          className={`form-input ${error ? "plugin-input-error" : ""} ${className}`.trim()}
        />
        {selectedFiles.length > 0 && (
          <div className="plugin-file-selected">
            <span>
              Selected: {selectedFiles.map((file) => file.name).join(", ")}
            </span>
            <button
              type="button"
              className="action-button secondary compact"
              onClick={clearSelection}
              disabled={disabled}
            >
              Clear
            </button>
          </div>
        )}
      </div>
    );

    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
      required,
      children: control,
    });
  },
  FileDownload: ({
    label,
    onClick,
    variant = "primary",
    disabled = false,
    busy = false,
    compact = false,
    className = "",
  }) => (
    <button
      className={`action-button plugin-button ${buttonVariantClass(variant)} ${compact ? "compact" : ""} ${className}`.trim()}
      onClick={typeof onClick === "function" ? onClick : undefined}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      type="button"
    >
      <PluginIcon name="Download" size={16} />
      {safeText(label) || "Download"}
    </button>
  ),
};
