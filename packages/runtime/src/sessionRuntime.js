/** @param {{ logger?: import("./contracts.js").Logger }} [dependencies] */
export function createSessionRuntimeModule({ logger } = {}) {
  /** Session generations invalidate asynchronous work before caches are cleared. */
  function createSessionRuntime() {
    let generation = 0;
    const cleanups = new Set();
    let controller = new AbortController();
    return {
      capture: () => ({ generation, signal: controller.signal }),
      isCurrent: (snapshot) => snapshot.generation === generation,
      onReset(cleanup) {
        cleanups.add(cleanup);
        return () => cleanups.delete(cleanup);
      },
      reset() {
        generation += 1;
        controller.abort();
        controller = new AbortController();
        for (const cleanup of [...cleanups]) {
          try {
            cleanup();
          } catch (error) {
            logger?.error?.("[Runtime] Session cleanup failed", error);
          }
        }
        return generation;
      },
    };
  }
  const sessionRuntime = createSessionRuntime();

  return { createSessionRuntime, sessionRuntime };
}
