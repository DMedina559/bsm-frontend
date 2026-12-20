import { getSessionStorageKey } from "./sessionBoundary.js";
/** Versioned, validated preferences with safe migrations and tab subscriptions. */
/** @param {import("./preferenceStore.d.ts").PreferenceStorage} [storage]
 * @param {Record<string, import("./preferenceStore.d.ts").PreferenceDefinition>} [definitions]
 * @param {import("./preferenceStore.d.ts").PreferenceEvents} [events]
 * @returns {import("./preferenceStore.d.ts").PreferenceStore} */
export function createPreferenceStore(storage, definitions = {}, events = {}) {
  const listeners = new Map();
  const memory = new Map();
  const keyFor = (identity, name) =>
    getSessionStorageKey(identity, `preference:${name}`);
  const emit = (callbacks) =>
    callbacks?.forEach((listener) => {
      try {
        listener();
      } catch {
        /* One subscriber cannot interrupt other observers. */
      }
    });
  const notify = (key) => emit(listeners.get(key));
  const onStorage = (event) => {
    if (event.storageArea && storage && event.storageArea !== storage) return;
    if (event.key === null) {
      memory.clear();
      listeners.forEach(emit);
    } else {
      memory.delete(event.key);
      notify(event.key);
    }
  };
  const definitionFor = (name) =>
    Object.hasOwn(definitions, name) ? definitions[name] : undefined;
  const persist = (key, version, value) => {
    let raw;
    try {
      raw = JSON.stringify({ version, value });
    } catch {
      return false;
    }
    try {
      const target = storage;
      if (!target) throw new Error("Storage unavailable");
      target.setItem(key, raw);
      memory.delete(key);
    } catch {
      memory.set(key, raw);
    }
    return true;
  };
  /** @type {import("./preferenceStore.d.ts").PreferenceStore} */
  const store = {
    subscribe(identity, name, listener) {
      const key = keyFor(identity, name);
      if (!key) return () => {};
      if (!listeners.size) events.addEventListener?.("storage", onStorage);
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(listener);
      return () => {
        listeners.get(key)?.delete(listener);
        if (!listeners.get(key)?.size) listeners.delete(key);
        if (!listeners.size) events.removeEventListener?.("storage", onStorage);
      };
    },
    read(identity, name, fallback, validate = () => true) {
      const key = keyFor(identity, name);
      if (!key) return fallback;
      try {
        const raw = memory.has(key) ? memory.get(key) : storage?.getItem(key);
        if (raw == null) return fallback;
        let parsed = JSON.parse(raw);
        const definition = definitionFor(name);
        const version = definition?.version ?? 1;
        const valid = (value) =>
          validate(value) &&
          (!definition?.validate || definition.validate(value));
        if (Number.isInteger(parsed?.version) && parsed.version < version) {
          while (parsed.version < version) {
            const migrations = definition?.migrations;
            const migrate =
              migrations && Object.hasOwn(migrations, parsed.version)
                ? migrations[parsed.version]
                : undefined;
            if (typeof migrate !== "function") return fallback;
            parsed = {
              version: parsed.version + 1,
              value: migrate(parsed.value),
            };
          }
          if (!valid(parsed.value) || !persist(key, version, parsed.value))
            return fallback;
        }
        return parsed?.version === version && valid(parsed.value)
          ? parsed.value
          : fallback;
      } catch {
        return fallback;
      }
    },
    validate(name, value) {
      try {
        const definition = definitionFor(name);
        return !definition?.validate || Boolean(definition.validate(value));
      } catch {
        return false;
      }
    },
    write(identity, name, value) {
      const key = keyFor(identity, name);
      const definition = definitionFor(name);
      if (!key || !store.validate(name, value)) return false;
      if (!persist(key, definition?.version ?? 1, value)) return false;
      notify(key);
      return true;
    },
    remove(identity, name) {
      const key = keyFor(identity, name);
      if (!key) return false;
      try {
        const target = storage;
        if (!target) throw new Error("Storage unavailable");
        target.removeItem(key);
        memory.delete(key);
      } catch {
        memory.set(key, null);
      }
      notify(key);
      return true;
    },
  };
  return store;
}
