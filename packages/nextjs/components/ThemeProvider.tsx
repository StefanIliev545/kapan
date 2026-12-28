"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider } from "next-themes";
import { type ThemeProviderProps } from "next-themes/dist/types";
import { Theme } from "@radix-ui/themes";
import { usePathname } from "next/navigation";
import { applyThemeToDocument, isAppExperience } from "~~/utils/appTheme";

/**
 * ThemeProvider. Always dark, with one of two daisyUI themes: `kapan` on the landing page and
 * `kapan-app` on the app's own routes (see utils/appTheme.ts).
 */
export const ThemeProvider = ({ children, ...props }: ThemeProviderProps) => {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      forcedTheme="dark"
      disableTransitionOnChange
      {...props}
    >
      <Theme appearance="dark">{children}</Theme>
      {/* Keep DaisyUI's data-theme in step with the route */}
      <KapanThemeSync />
    </NextThemesProvider>
  );
};

const KapanThemeSync = () => {
  const pathname = usePathname();
  React.useEffect(() => {
    applyThemeToDocument(isAppExperience(pathname ?? "", window.location.hostname));
  }, [pathname]);
  return null;
};
