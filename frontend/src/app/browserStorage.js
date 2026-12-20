/** Browser persistence with an instance-local fallback and deletion tombstones. */
function createBrowserStorage(area) {
  const memory = new Map();
  const isDeleted = (key) => memory.has(key) && memory.get(key) === null;
  return {
    keys() {
      try {
        return [
          ...new Set([
            ...Array.from({ length: globalThis[area].length }, (_, index) =>
              globalThis[area].key(index),
            ),
            ...memory.keys(),
          ]),
        ].filter((key) => typeof key === "string" && !isDeleted(key));
      } catch {
        return [...memory.keys()].filter((key) => !isDeleted(key));
      }
    },
    getItem(key) {
      if (memory.has(key)) return memory.get(key);
      try {
        return globalThis[area].getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        globalThis[area].setItem(key, value);
        memory.delete(key);
      } catch {
        memory.set(key, String(value));
      }
    },
    removeItem(key) {
      try {
        globalThis[area].removeItem(key);
        memory.delete(key);
      } catch {
        memory.set(key, null);
      }
    },
  };
}
export const localSettings = createBrowserStorage("localStorage");
export const sessionSettings = createBrowserStorage("sessionStorage");
