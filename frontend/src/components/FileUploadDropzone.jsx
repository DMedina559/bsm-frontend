import React, { useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import "./FileUploadDropzone.css";

function matchesAccept(file, accept) {
  if (!accept || !file) return true;
  const rules = accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return true;
  const fileName = (file.name || "").toLowerCase();
  const fileType = (file.type || "").toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return fileName.endsWith(rule);
    if (rule.endsWith("/*")) return fileType.startsWith(rule.slice(0, -1));
    return fileType === rule;
  });
}

const FileUploadDropzone = ({
  id,
  name,
  title,
  description,
  uploadingDescription,
  accept,
  multiple = false,
  required = false,
  disabled = false,
  uploading = false,
  buttonLabel,
  uploadingButtonLabel = "Uploading…",
  inputLabel,
  ariaInvalid,
  ariaDescribedBy,
  ariaLabelledBy,
  compact = false,
  className = "",
  onFileSelect,
  onFilesSelect,
  onInvalidFile,
}) => {
  const generatedId = useId();
  const inputId = id || `file-upload-${generatedId}`;
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const isBlocked = disabled || uploading;
  const effectiveDescription =
    description ??
    (multiple
      ? "Drag and drop files here, or choose them from your device."
      : "Drag and drop a file here, or choose one from your device.");
  const effectiveUploadingDescription =
    uploadingDescription ?? (multiple ? "Uploading files…" : "Uploading file…");
  const effectiveButtonLabel =
    buttonLabel ?? (multiple ? "Choose Files" : "Choose File");

  const dispatchFiles = async (fileList, { ignoreDisabled = false } = {}) => {
    const rawFiles = Array.from(fileList || []).filter(Boolean);
    const blocked = ignoreDisabled ? uploading : isBlocked;
    if (!rawFiles.length || blocked) return;

    const validFiles = [];
    for (const file of rawFiles) {
      if (onInvalidFile && accept && !matchesAccept(file, accept)) {
        onInvalidFile(file);
        continue;
      }
      validFiles.push(file);
    }
    if (!validFiles.length) return;

    if (onFilesSelect) {
      await onFilesSelect(multiple ? validFiles : [validFiles[0]]);
    } else if (onFileSelect) {
      await onFileSelect(validFiles[0]);
    }
  };

  const handleInputChange = async (event) => {
    const input = event.target;
    const files = Array.from(input.files || []);
    try {
      await dispatchFiles(files, { ignoreDisabled: true });
    } finally {
      input.value = "";
    }
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!isBlocked) setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (event) => {
    event.preventDefault();
    setIsDragging(false);
    if (isBlocked) return;
    await dispatchFiles(event.dataTransfer?.files);
  };

  return (
    <div
      className={[
        "file-upload-dropzone",
        compact ? "is-compact" : "",
        isDragging ? "is-dragging" : "",
        isBlocked ? "is-disabled" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="file-upload-info">
        <div className="file-upload-icon" aria-hidden="true">
          <Upload size={compact ? 18 : 20} />
        </div>
        <div className="file-upload-copy">
          {title && <h3 className="file-upload-title">{title}</h3>}
          <p className="file-upload-description">
            {uploading ? effectiveUploadingDescription : effectiveDescription}
          </p>
        </div>
      </div>
      <div className="file-upload-picker">
        <input
          ref={inputRef}
          id={inputId}
          name={name}
          type="file"
          aria-label={
            ariaLabelledBy ? undefined : inputLabel || title || "Upload file"
          }
          aria-labelledby={ariaLabelledBy}
          aria-invalid={ariaInvalid ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={ariaDescribedBy}
          accept={accept}
          multiple={multiple}
          required={required}
          onChange={handleInputChange}
          disabled={isBlocked}
          className="file-upload-input"
        />
        <label
          htmlFor={inputId}
          className={`action-button secondary file-upload-trigger ${isBlocked ? "disabled" : ""}`.trim()}
        >
          <Upload size={15} aria-hidden="true" />
          {uploading ? uploadingButtonLabel : effectiveButtonLabel}
        </label>
      </div>
    </div>
  );
};

export default FileUploadDropzone;
