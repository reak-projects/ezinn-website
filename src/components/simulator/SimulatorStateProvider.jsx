import { useReducer } from "react";
import { mockReservations } from "../../data/mockReservations";
import {
  createInitialSimulatorState,
  simulatorReducer,
} from "./simulatorState";
import { SimulatorStateContext } from "./simulatorContext";

export function SimulatorStateProvider({ children }) {
  const [state, dispatch] = useReducer(
    simulatorReducer,
    mockReservations,
    createInitialSimulatorState
  );

  return (
    <SimulatorStateContext.Provider value={{ state, dispatch }}>
      {children}
    </SimulatorStateContext.Provider>
  );
}
