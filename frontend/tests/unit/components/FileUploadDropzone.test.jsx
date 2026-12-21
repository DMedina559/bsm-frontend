import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import FileUploadDropzone from "../../../src/components/FileUploadDropzone";

describe("FileUploadDropzone", () => {
  it("calls onFileSelect when a file is chosen via input", () => {
    const onFileSelect = vi.fn();
    render(
      <FileUploadDropzone
        title="Upload Backup"
        inputLabel="Backup file"
        accept=".bsmbackup,.tar"
        onFileSelect={onFileSelect}
      />,
    );

    const file = new File(["backup"], "world.bsmbackup", {
      type: "application/octet-stream",
    });
    const input = screen.getByLabelText("Backup file");
    fireEvent.change(input, { target: { files: [file] } });

    expect(onFileSelect).toHaveBeenCalledTimes(1);
    expect(onFileSelect).toHaveBeenCalledWith(file);
  });

  it("supports drag-and-drop selection and highlights while dragging", () => {
    const onFileSelect = vi.fn();
    const { container } = render(
      <FileUploadDropzone
        title="Upload World"
        accept=".mcworld,.zip"
        onFileSelect={onFileSelect}
      />,
    );

    const dropzone = container.querySelector(".file-upload-dropzone");
    fireEvent.dragOver(dropzone);
    expect(dropzone).toHaveClass("is-dragging");

    const file = new File(["world"], "survival.mcworld", {
      type: "application/zip",
    });
    fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });

    expect(dropzone).not.toHaveClass("is-dragging");
    expect(onFileSelect).toHaveBeenCalledWith(file);
  });

  it("rejects mismatched dropped files when onInvalidFile is provided", () => {
    const onFileSelect = vi.fn();
    const onInvalidFile = vi.fn();
    const { container } = render(
      <FileUploadDropzone
        title="Import Backup"
        accept=".bsmbackup,.tar"
        onFileSelect={onFileSelect}
        onInvalidFile={onInvalidFile}
      />,
    );

    const badFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    fireEvent.drop(container.querySelector(".file-upload-dropzone"), {
      dataTransfer: { files: [badFile] },
    });

    expect(onFileSelect).not.toHaveBeenCalled();
    expect(onInvalidFile).toHaveBeenCalledWith(badFile);
  });

  it("ignores drops while disabled or uploading", () => {
    const onFileSelect = vi.fn();
    const { container } = render(
      <FileUploadDropzone
        title="Upload World"
        uploading
        uploadingDescription="Uploading world…"
        onFileSelect={onFileSelect}
      />,
    );

    expect(screen.getByText("Uploading world…")).toBeInTheDocument();
    const file = new File(["world"], "world.mcworld");
    fireEvent.drop(container.querySelector(".file-upload-dropzone"), {
      dataTransfer: { files: [file] },
    });

    expect(onFileSelect).not.toHaveBeenCalled();
  });
});
