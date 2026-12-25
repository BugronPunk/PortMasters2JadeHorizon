import { createContext, useContext } from "react";

// What the dock along the bottom offers to the screen above it.
type Quay = {
  // Where the screen's action goes. Null until the dock has drawn itself, and
  // for a screen that stands without one.
  slot: HTMLElement | null;
  // What pressing on leads to, for the second line of the button.
  next: string | null;
};

const QuayContext = createContext<Quay>({ slot: null, next: null });

export const QuayProvider = QuayContext.Provider;
export const useQuay = () => useContext(QuayContext);
