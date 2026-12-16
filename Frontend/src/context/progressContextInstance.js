import { createContext, useContext } from "react";

export const ProgressContext = createContext();

export function useProgress() {
  return useContext(ProgressContext);
}
