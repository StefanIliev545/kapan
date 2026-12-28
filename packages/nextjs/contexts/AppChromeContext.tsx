"use client";

import { type ReactNode, createContext, useContext, useMemo, useState } from "react";

/**
 * State shared between the app's chrome (AppHeader, AppBottomNav) and the things that feed it.
 *
 * - `networkSlot`: the element in the header where the network switcher is drawn. The switcher
 *   itself (components/NetworkFilter.tsx) is still owned by the page, because the page owns the
 *   selected network; it portals into this slot. Without a provider or a slot it renders in place.
 *   TODO: lift the selected network into a context so Markets and Orders can show the switcher too
 *   (docs/redesign/HANDOFF.md, "Header and network switcher (on every page)").
 * - `activeOrdersCount`: number shown next to "Orders". Published by PendingOrdersDrawer, which
 *   already loads the orders, so the header doesn't fetch them a second time.
 */
interface AppChromeValue {
  networkSlot: HTMLElement | null;
  setNetworkSlot: (el: HTMLElement | null) => void;
  activeOrdersCount: number;
  setActiveOrdersCount: (count: number) => void;
}

const noop = () => undefined;
const DEFAULT_VALUE: AppChromeValue = {
  networkSlot: null,
  setNetworkSlot: noop,
  activeOrdersCount: 0,
  setActiveOrdersCount: noop,
};

const AppChromeContext = createContext<AppChromeValue>(DEFAULT_VALUE);

export const AppChromeProvider = ({ children }: { children: ReactNode }) => {
  const [networkSlot, setNetworkSlot] = useState<HTMLElement | null>(null);
  const [activeOrdersCount, setActiveOrdersCount] = useState(0);
  const value = useMemo(
    () => ({ networkSlot, setNetworkSlot, activeOrdersCount, setActiveOrdersCount }),
    [networkSlot, activeOrdersCount],
  );
  return <AppChromeContext.Provider value={value}>{children}</AppChromeContext.Provider>;
};

/** Safe without a provider: returns an empty slot and a zero count. */
export const useAppChrome = () => useContext(AppChromeContext);
