import { sessionRuntime } from "../app/sessionRuntime";

const notices = new Map();
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

sessionRuntime.onReset(() => {
  if (notices.size === 0) return;
  notices.clear();
  emit();
});

export function recordApiDeprecation(backend, detail) {
  if (!backend || !detail) return;
  const current = notices.get(backend);
  if (
    current &&
    current.version === detail.version &&
    current.deprecation === detail.deprecation &&
    current.sunset === detail.sunset
  )
    return;
  notices.set(backend, Object.freeze({ ...detail }));
  emit();
}

export function getApiDeprecation(backend) {
  return notices.get(backend) ?? null;
}

export function subscribeApiDeprecation(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
