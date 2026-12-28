"use client";

import React from "react";

interface DashboardLayoutProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Page frame of the redesigned app: edge to edge, with the gutter from styles/kapan-app.css
 * (16 / 24 / 36 / 48px by window width). No max width: the design uses the full screen
 * (docs/redesign/HANDOFF.md, rule 6). The theme is set on <html> by components/ThemeProvider.tsx.
 */
export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children, className = "" }) => (
  <div className={`tablet:pb-8 wide:pt-7 px-[var(--k-gutter)] pb-5 pt-1 ${className}`}>{children}</div>
);
