import { createContext } from "react";

export const PluginStreamSimulatorContext = createContext(null);

export function createStreamSimulatorBus() {
  const listeners = new Set();
  return {
    addMessageListener(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    emit(message) {
      [...listeners].forEach((listener) => {
        try {
          listener(message);
        } catch {
          // Ignore faulty subscriber during simulation
        }
      });
    },
  };
}
