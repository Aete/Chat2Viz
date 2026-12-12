import { create } from "zustand";

interface UIStore {
  isChartPaneOpen: boolean;
  setChartPaneOpen: (open: boolean) => void;
  toggleChartPane: () => void;
}

export const useUIStore = create<UIStore>((set) => ({
  isChartPaneOpen: false,
  setChartPaneOpen: (open) => set({ isChartPaneOpen: open }),
  toggleChartPane: () =>
    set((state) => ({ isChartPaneOpen: !state.isChartPaneOpen })),
}));
