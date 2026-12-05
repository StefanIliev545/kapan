import type { ReactNode } from "react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Positions | Kapan Finance",
  robots: { index: false, follow: false },
};

export default function PositionsLayout({ children }: { children: ReactNode }) {
  return children;
}
