"use client";

import { useEffect } from "react";

/**
 * Ensures the landing theme (`kapan`) is applied. Only for landing-side pages.
 * The app's own routes use `kapan-app`, which KapanThemeSync in components/ThemeProvider.tsx sets;
 * don't call this hook there or it will switch the page back.
 */
export const useKapanTheme = () => {
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-theme", "kapan");
    html.classList.add("dark");
    html.classList.remove("light");
  }, []);
};

/**
 * Alias for useKapanTheme - kept for compatibility.
 */
export const useKapanThemePersistent = useKapanTheme;
