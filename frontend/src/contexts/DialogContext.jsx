import React, {
  createContext,
  useCallback,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Modal from "../components/Modal";
const DialogContext = createContext();
export const useDialog = () => use(DialogContext);

function normalizeDialogText(value) {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function DialogHost({ openRef }) {
  const [dialog, setDialog] = useState(null);
  const [value, setValue] = useState("");
  const resolverRef = useRef(null);
  const dialogIdRef = useRef(0);
  const settle = useCallback((result) => {
    resolverRef.current?.resolve(result);
    resolverRef.current = null;
    setDialog(null);
  }, []);
  const open = useCallback(
    (type, messageOrOptions) =>
      new Promise((resolve) => {
        // Only one interactive confirmation may be active at a time.
        if (resolverRef.current) {
          resolverRef.current.resolve(resolverRef.current.cancelValue);
        }
        resolverRef.current = {
          resolve,
          cancelValue: type === "prompt" ? null : false,
        };
        const isPlainOptions =
          typeof messageOrOptions === "object" &&
          messageOrOptions !== null &&
          !Array.isArray(messageOrOptions);
        const options = isPlainOptions
          ? messageOrOptions
          : {
              message:
                typeof messageOrOptions === "boolean"
                  ? messageOrOptions
                    ? "Are you sure you want to continue?"
                    : ""
                  : normalizeDialogText(messageOrOptions),
            };
        dialogIdRef.current += 1;
        setValue("");
        setDialog({
          id: dialogIdRef.current,
          type,
          title: normalizeDialogText(options.title) || undefined,
          message: normalizeDialogText(options.message),
          confirmLabel: normalizeDialogText(options.confirmLabel) || undefined,
          cancelLabel: normalizeDialogText(options.cancelLabel) || undefined,
          variant: options.variant === "danger" ? "danger" : undefined,
        });
      }),
    [],
  );
  useEffect(() => {
    openRef.current = open;
    return () => {
      if (openRef.current === open) openRef.current = null;
      if (resolverRef.current) {
        resolverRef.current.resolve(resolverRef.current.cancelValue);
        resolverRef.current = null;
      }
    };
  }, [open, openRef]);

  if (!dialog) return null;
  return (
    <Modal
      key={dialog.id}
      title={
        dialog.title ||
        (dialog.type === "prompt" ? "Send console command" : "Confirm action")
      }
      onClose={() => settle(dialog.type === "prompt" ? null : false)}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          settle(dialog.type === "prompt" ? value.trim() : true);
        }}
      >
        <p className="dialog-message" id="action-message">
          {dialog.message}
        </p>
        {dialog.type === "prompt" && (
          <div className="form-group">
            <label className="form-label" htmlFor="action-value">
              Command
            </label>
            <input
              id="action-value"
              className="form-input"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              required
              data-autofocus
              autoComplete="off"
              aria-describedby="action-message"
            />
          </div>
        )}
        <div className="form-actions">
          <button
            type="button"
            className="action-button secondary"
            data-autofocus={dialog.type === "confirm" ? true : undefined}
            onClick={() => settle(dialog.type === "prompt" ? null : false)}
          >
            {dialog.cancelLabel || "Cancel"}
          </button>
          <button
            type="submit"
            className={`action-button ${dialog.variant === "danger" ? "danger-button" : "primary-button"}`}
          >
            {dialog.confirmLabel ||
              (dialog.type === "prompt" ? "Send command" : "Continue")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function DialogProvider({ children }) {
  const openRef = useRef(null);
  const confirmAction = useCallback(
    (message) =>
      openRef.current?.("confirm", message) ?? Promise.resolve(false),
    [],
  );
  const promptAction = useCallback(
    (message) => openRef.current?.("prompt", message) ?? Promise.resolve(null),
    [],
  );
  const contextValue = useMemo(
    () => ({ confirmAction, promptAction }),
    [confirmAction, promptAction],
  );
  return (
    <DialogContext value={contextValue}>
      {children}
      <DialogHost openRef={openRef} />
    </DialogContext>
  );
}
