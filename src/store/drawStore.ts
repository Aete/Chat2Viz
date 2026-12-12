// REQ-DRAW-07: one store for the area-of-interest shapes; Viz reads it.
import { create } from "zustand";
import type { DrawShape } from "../types/command";

interface DrawStore {
  shapes: DrawShape[];
  setShapes: (shapes: DrawShape[]) => void;
  clearShapes: () => void;
}

const useDrawStore = create<DrawStore>((set) => ({
  shapes: [],
  setShapes: (shapes) => set({ shapes }),
  clearShapes: () => set({ shapes: [] }),
}));

export default useDrawStore;
