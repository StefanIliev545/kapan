"use client";

import type { PropsWithChildren } from "react";
import { useKapanThemePersistent } from "~~/hooks/useKapanTheme";

export function DashboardLayout({ children }: PropsWithChildren) {
  useKapanThemePersistent();

  return (
    <div className="min-h-screen bg-base-100">
      <div className="mx-auto max-w-[76rem] px-4 pb-8 pt-5 sm:px-6 sm:pt-8">{children}</div>
    </div>
  );
}
