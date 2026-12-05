import { createStore } from "zustand/vanilla";

interface ProtocolTotals {
  complete: boolean;
  supply: number;
  borrow: number;
}

interface DashboardTotals {
  protocols: Record<string, ProtocolTotals>;
  totalSupplied: number;
  totalBorrowed: number;
  totalNet: number;
  loadedProtocolCount: number;
  setProtocolTotals: (protocol: string, supply: number, borrow: number, complete?: boolean) => void;
}

export function createDashboardTotalsStore(connected: boolean) {
  return createStore<DashboardTotals>()(set => ({
    protocols: {},
    totalSupplied: 0,
    totalBorrowed: 0,
    totalNet: 0,
    loadedProtocolCount: 0,
    setProtocolTotals: (protocol, supply, borrow, complete = true) => {
      if (!connected) {
        return;
      }

      set(state => {
        const previous = state.protocols[protocol];
        if (!Number.isFinite(supply) || supply < 0 || !Number.isFinite(borrow) || borrow < 0) {
          complete = false;
          supply = Number.isFinite(supply) && supply >= 0 ? supply : previous?.supply ?? 0;
          borrow = Number.isFinite(borrow) && borrow >= 0 ? borrow : previous?.borrow ?? 0;
        }
        const unchanged = previous?.supply === supply && previous?.borrow === borrow && previous.complete === complete;
        if (unchanged) {
          return state;
        }

        const protocols = {
          ...state.protocols,
          [protocol]: {
            complete,
            supply,
            borrow,
          },
        };
        const entries = Object.values(protocols);
        const totalSupplied = entries.reduce((sum, entry) => sum + entry.supply, 0);
        const totalBorrowed = entries.reduce((sum, entry) => sum + entry.borrow, 0);
        return {
          protocols,
          totalSupplied,
          totalBorrowed,
          totalNet: totalSupplied - totalBorrowed,
          loadedProtocolCount: entries.filter(entry => entry.complete).length,
        };
      });
    },
  }));
}
