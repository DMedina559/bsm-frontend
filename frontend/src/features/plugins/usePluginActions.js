import { useNavigate } from "react-router-dom";
import { captureStateRequest } from "../../app/applicationState";
import { trackCommandResult } from "../../app/commandTracking";
import { request, downloadFile } from "../../api/transport";
import { useScopedMutation } from "../../app/publicRequests";
import { useDialog } from "../../contexts/DialogContext";
import { useToast } from "../../contexts/ToastContext";
import {
  ALLOWED_ACTION_METHODS,
  normalizePluginEndpoint,
} from "./pluginSchema";

function containsFile(value) {
  if (value instanceof File) return true;
  if (Array.isArray(value)) return value.some((item) => item instanceof File);
  return false;
}

function serializeActionBody(payload) {
  if (!Object.values(payload).some(containsFile)) return payload;
  const form = new FormData();
  Object.entries(payload).forEach(([key, value]) => {
    if (value == null) return;
    if (Array.isArray(value) && value.some((item) => item instanceof Blob)) {
      value.forEach((item) => {
        if (item instanceof Blob) form.append(key, item);
      });
    } else if (value instanceof Blob) {
      form.append(key, value);
    } else if (typeof value === "object") {
      form.append(key, JSON.stringify(value));
    } else {
      form.append(key, String(value));
    }
  });
  return form;
}

export function usePluginActions({
  scope,
  formState,
  formStateRef,
  selectedServer,
  query,
  searchParams,
  setSearchParams,
  setActiveModalId,
  setFormState,
  resetFormState,
  validateForm,
  dryRun = false,
  onDryRunAction,
}) {
  const { addToast } = useToast();
  const dialog = useDialog();
  const navigate = useNavigate();

  const write = useScopedMutation(
    scope,
    async (action, { signal, session, assertCurrent }) => {
      const endpoint = normalizePluginEndpoint(action.endpoint);
      if (!endpoint) {
        throw new Error("Invalid or unsafe action endpoint.");
      }

      if (action.type === "download_file") {
        await downloadFile(endpoint, action.filename || "download", {
          signal,
          session,
        });
        return null;
      }

      const method = String(action.method ?? "POST").toUpperCase();
      if (!ALLOWED_ACTION_METHODS.has(method)) {
        throw new Error(`Unsupported action HTTP method: ${method}`);
      }

      const currentFormState = formStateRef?.current ?? formState ?? {};
      const mergedPayload = {
        ...(action.payload ?? {}),
        ...(action.includeFormState ? currentFormState : {}),
      };
      const requestOptions = {
        method,
        signal,
        session,
      };
      if (
        method !== "GET" &&
        (method !== "DELETE" || Object.keys(mergedPayload).length > 0)
      ) {
        requestOptions.body = serializeActionBody(mergedPayload);
      }

      const ticket = captureStateRequest(signal);
      const result = await request(endpoint, requestOptions);
      assertCurrent();
      trackCommandResult(result, {
        ticket,
        kind: "plugin",
        serverName: action.payload?.server_name ?? selectedServer,
        affectedKeys:
          action.refresh && query.canRefresh ? [query.queryKey] : [],
      });
      if (
        result != null &&
        typeof result === "object" &&
        result.status !== "success" &&
        !result.task_id
      ) {
        throw new Error(result?.message || "Action failed");
      }
      if (action.refresh && query.canRefresh) await query.refetch();
      assertCurrent();
      return result;
    },
  );

  const executeSingleAction = async (action) => {
    if (!action || typeof action !== "object") return true;

    if (action.confirm && dialog?.confirmAction) {
      const confirmed = await dialog.confirmAction(action.confirm);
      if (!confirmed) return false;
    }

    if (action.type === "api_call" || action.type === "download_file") {
      if (
        action.type === "api_call" &&
        action.includeFormState &&
        !action.skipValidation &&
        validateForm
      ) {
        const validation = validateForm();
        if (!validation.valid) {
          addToast("Please fix the highlighted form fields.", "error");
          return false;
        }
      }

      const endpoint = normalizePluginEndpoint(action.endpoint);
      if (!endpoint) {
        addToast("Invalid or unsafe action endpoint.", "error");
        return false;
      }

      if (dryRun) {
        const currentFormState = formStateRef?.current ?? formState ?? {};
        const method =
          action.type === "download_file"
            ? "GET"
            : String(action.method ?? "POST").toUpperCase();
        const payload =
          action.type === "download_file"
            ? { filename: action.filename || "download" }
            : {
                ...(action.payload ?? {}),
                ...(action.includeFormState ? currentFormState : {}),
              };
        onDryRunAction?.({
          type: action.type,
          method,
          endpoint,
          payload,
          timestamp: Date.now(),
        });
        addToast(
          `Dry run: ${action.type === "download_file" ? "Download" : method} ${endpoint}`,
          "info",
        );
        if (action.resetForm) resetFormState?.();
        if (action.closeModal) setActiveModalId?.(null);
        return true;
      }

      try {
        const result = await write.mutateAsync(action);
        if (action.type === "api_call") {
          addToast(
            result?.message ||
              (result?.task_id ? "Action started" : "Action successful"),
            result?.task_id ? "info" : "success",
          );
          if (action.resetForm) resetFormState?.();
          if (action.closeModal) setActiveModalId?.(null);
        }
        return true;
      } catch (error) {
        if (error.name !== "AbortError")
          addToast(error.message || "Action error", "error");
        return false;
      }
    }

    if (action.type === "navigate") {
      if (action.route) {
        if (
          typeof action.route !== "string" ||
          !action.route.startsWith("/") ||
          action.route.startsWith("//") ||
          action.route.includes("\\")
        ) {
          addToast("Invalid navigation route.", "error");
          return false;
        }
        if (dryRun) {
          onDryRunAction?.({
            type: "navigate",
            route: action.route,
            timestamp: Date.now(),
          });
          addToast(`Dry run: navigate to ${action.route}`, "info");
          return true;
        }
        navigate(action.route);
        return true;
      }

      const next = action.replaceParams
        ? new URLSearchParams()
        : new URLSearchParams(searchParams);
      if (action.url) {
        const safeUrl = normalizePluginEndpoint(action.url);
        if (!safeUrl) {
          addToast("Invalid navigation URL.", "error");
          return false;
        }
        next.set("url", safeUrl);
      } else if (action.replaceParams && searchParams.has("url")) {
        next.set("url", searchParams.get("url"));
      }
      if (action.params && typeof action.params === "object") {
        Object.entries(action.params).forEach(([key, value]) => {
          if (value === null || value === undefined || value === "") {
            next.delete(key);
          } else {
            next.set(key, String(value));
          }
        });
      }
      if (dryRun) {
        onDryRunAction?.({
          type: "navigate",
          params: Object.fromEntries(next.entries()),
          timestamp: Date.now(),
        });
        addToast(`Dry run: navigate ?${next.toString()}`, "info");
        return true;
      }
      setSearchParams(next);
      return true;
    }

    if (action.type === "open_modal" && action.modalId) {
      setActiveModalId?.(action.modalId);
      return true;
    }

    if (action.type === "close_modal") {
      setActiveModalId?.(null);
      return true;
    }

    if (action.type === "refresh") {
      if (dryRun) {
        onDryRunAction?.({ type: "refresh", timestamp: Date.now() });
        addToast("Dry run: refresh page", "info");
        return true;
      }
      if (query?.canRefresh) await query.refetch();
      return true;
    }

    if (action.type === "copy") {
      const text = String(action.text ?? action.content ?? "");
      try {
        await navigator.clipboard.writeText(text);
        addToast(action.message || "Copied to clipboard", "success");
        return true;
      } catch {
        addToast("Could not copy. Select and copy the text manually.", "error");
        return false;
      }
    }

    if (action.type === "reset_form") {
      resetFormState?.();
      return true;
    }

    if (action.type === "set_field" && setFormState) {
      const updates =
        action.fields && typeof action.fields === "object"
          ? action.fields
          : action.field
            ? { [action.field]: action.value }
            : null;
      if (updates) {
        const nextState = {
          ...(formStateRef?.current ?? formState ?? {}),
          ...updates,
        };
        if (formStateRef) formStateRef.current = nextState;
        setFormState(nextState);
      }
      return true;
    }

    if (action.type === "toast") {
      const variant = ["info", "success", "warning", "error"].includes(
        action.variant,
      )
        ? action.variant
        : "info";
      if (action.message) {
        addToast(String(action.message), variant);
      }
      if (dryRun) {
        onDryRunAction?.({
          type: "toast",
          payload: { message: action.message, variant },
          timestamp: Date.now(),
        });
      }
      return true;
    }

    return true;
  };

  const handleAction = async (actionOrList) => {
    if (Array.isArray(actionOrList)) {
      for (const action of actionOrList) {
        const ok = await executeSingleAction(action);
        if (!ok) break;
      }
      return;
    }
    await executeSingleAction(actionOrList);
  };

  return {
    handleAction,
    isPending: write.isPending,
  };
}
