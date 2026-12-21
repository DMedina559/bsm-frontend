import { useId } from "react";
import FileUploadDropzone from "../../../components/FileUploadDropzone";
import { normalizeSelectOptions } from "../pluginSchema";
import { PluginIcon } from "./icons";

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
          {label}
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
          {error}
        </span>
      )}
      {helpText && (
        <span
          id={inputId ? `${inputId}-help` : undefined}
          className="form-help-text"
        >
          {helpText}
        </span>
      )}
    </div>
  );
}

export const formsComponents = {
  Button: ({
    label,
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
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      type="button"
    >
      {icon && <PluginIcon name={icon} size={16} />}
      {label}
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
        type={type}
        value={value ?? ""}
        onChange={(event) => onChange && onChange(event.target.value)}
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
        onChange={(event) => onChange && onChange(event.target.value)}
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
    value = 0,
    onChange,
    min = 0,
    max = 100,
    step = 1,
    disabled = false,
    className = "",
  }) {
    const fallbackId = useId();
    const inputId = id || (label || helpText || error ? fallbackId : undefined);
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
          aria-invalid={error ? true : undefined}
          aria-describedby={buildDescribedBy(inputId, helpText, error)}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value ?? min}
          onChange={(event) => onChange && onChange(Number(event.target.value))}
          disabled={disabled}
          className="slider-input"
        />
        <span className="slider-value-display">
          {value ?? min}
          {unit}
        </span>
      </div>
    );
    return renderFieldShell({
      inputId,
      label,
      helpText,
      error,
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
        onChange={(event) => onChange && onChange(event.target.value)}
        required={required}
        className={`form-input ${error ? "plugin-input-error" : ""} ${className}`.trim()}
        disabled={disabled}
      >
        {placeholder && (
          <option value="" disabled={required}>
            {placeholder}
          </option>
        )}
        {normalized.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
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
    return (
      <div className="plugin-toggle-field">
        <div className={`switch-wrapper ${className}`.trim()}>
          <label className="switch" htmlFor={inputId}>
            <input
              type="checkbox"
              id={inputId}
              name={name}
              checked={Boolean(value)}
              onChange={(event) => onChange && onChange(event.target.checked)}
              required={required}
              aria-required={required || undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={buildDescribedBy(inputId, helpText, error)}
              disabled={disabled}
            />
            <span className="slider round"></span>
          </label>
          {label && (
            <label className="switch-label-text" htmlFor={inputId}>
              {label}
              {required && (
                <span className="plugin-required" aria-hidden="true">
                  {" "}
                  *
                </span>
              )}
            </label>
          )}
        </div>
        {error && (
          <span
            id={`${inputId}-error`}
            className="plugin-field-error"
            role="alert"
          >
            {error}
          </span>
        )}
        {helpText && (
          <span id={`${inputId}-help`} className="form-help-text">
            {helpText}
          </span>
        )}
      </div>
    );
  },
  Checkbox: function PluginCheckbox({
    value,
    onChange,
    label,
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
            checked={Boolean(value)}
            onChange={(event) => onChange && onChange(event.target.checked)}
            required={required}
            aria-required={required || undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={buildDescribedBy(inputId, helpText, error)}
            disabled={disabled}
          />
          {label && (
            <span className="form-label-inline">
              {label}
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
            {error}
          </span>
        )}
        {helpText && (
          <span id={`${inputId}-help`} className="form-help-text">
            {helpText}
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
    const selectedFiles = Array.isArray(value)
      ? value.filter((file) => file instanceof File)
      : value instanceof File
        ? [value]
        : [];
    const clearSelection = () => onChange && onChange(multiple ? [] : null);

    if (dropzone || title || description) {
      return (
        <div className={`plugin-file-upload ${className}`.trim()}>
          {label && (
            <span className="form-label" id={`${inputId}-label`}>
              {label}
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
            title={title}
            description={description}
            buttonLabel={buttonLabel}
            inputLabel={
              ariaLabel ||
              label ||
              title ||
              (name ? name.replace(/[_-]/g, " ") : "Upload file")
            }
            accept={accept}
            multiple={multiple}
            disabled={disabled}
            onFileSelect={(file) => onChange && onChange(file)}
            onFilesSelect={(files) =>
              onChange && onChange(multiple ? files : (files[0] ?? null))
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
              {error}
            </span>
          )}
          {helpText && <span className="form-help-text">{helpText}</span>}
        </div>
      );
    }

    const control = (
      <div className="plugin-file-upload">
        <input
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
            onChange && onChange(multiple ? files : files[0]);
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
      onClick={onClick}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      type="button"
    >
      <PluginIcon name="Download" size={16} />
      {label || "Download"}
    </button>
  ),
};
