import { createContext, useContext } from "react";

export const SimulatorStateContext = createContext(null);

export function useSimulatorState() {
  const context = useContext(SimulatorStateContext);
  if (!context) {
    throw new Error("useSimulatorState must be used within SimulatorStateProvider.");
  }
  return context;
}
