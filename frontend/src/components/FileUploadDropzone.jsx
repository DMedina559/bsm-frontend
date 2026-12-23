import React, { useId, useRef, useState } from "react";
import { Upload } from "lucide-react";
import "./FileUploadDropzone.css";

const STANDARD_FILE_EXTENSIONS = new Set([
  ".zip",
  ".tar",
  ".gz",
  ".tgz",
  ".json",
  ".txt",
  ".csv",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".pdf",
]);

function resolveNativeAccept(accept) {
  if (!accept) return undefined;
  const rules = accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (!rules.length) return undefined;
  // Mobile browsers (especially iOS Safari) grey out files with unregistered
  // custom extensions (.mcpack, .mcaddon, .mcworld, .bsmbackup) when passed to
  // the native input `accept` attribute. Keep client-side validation active.
  const hasCustomExtension = rules.some(
    (rule) => rule.startsWith(".") && !STANDARD_FILE_EXTENSIONS.has(rule),
  );
  return hasCustomExtension ? undefined : accept;
}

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
  title,
  description,
  uploadingDescription,
  accept,
  multiple = false,
  disabled = false,
  uploading = false,
  buttonLabel,
  uploadingButtonLabel = "Uploading…",
  inputLabel,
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
  const nativeAccept = resolveNativeAccept(accept);

  const dispatchFiles = async (fileList) => {
    const rawFiles = Array.from(fileList || []).filter(Boolean);
    if (!rawFiles.length || isBlocked) return;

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
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    await dispatchFiles(files);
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
          type="file"
          aria-label={inputLabel || title || "Upload file"}
          accept={nativeAccept}
          multiple={multiple}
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
