import { createContext, useContext } from "react";

/** What any page can ask of the frame around it. */
export const Shell = createContext<{ search: () => void }>({ search: () => {} });
export const useShell = () => useContext(Shell);
