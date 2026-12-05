"use client";

import type { PropsWithChildren } from "react";
import { useKapanThemePersistent } from "~~/hooks/useKapanTheme";

export function DashboardLayout({ children }: PropsWithChildren) {
  useKapanThemePersistent();

  return (
    <div className="min-h-screen bg-[#101012]">
      <div className="mx-auto max-w-[76rem] px-4 pb-8 pt-5 sm:px-6 sm:pt-6">{children}</div>
    </div>
  );
}
