import type { Metadata } from "next";
import localFont from "next/font/local";
import { RedactedAnalytics } from "~~/components/RedactedAnalytics";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import "~~/styles/globals.css";

const baseMetadata = getMetadata({
  title: "Kapan Finance | Manage Your DeFi Positions",
  description:
    "Compare lending markets and manage loans from your wallet. On supported markets, move a loan, change its collateral or debt asset, or use collateral to repay.",
});

export const metadata: Metadata = {
  ...baseMetadata,
};

const geist = localFont({ src: "./fonts/geist-latin.woff2", weight: "100 900", display: "swap" });
const geistMono = localFont({
  src: "./fonts/geist-mono-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-geist-mono",
  preload: false,
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="kapan" className="dark" suppressHydrationWarning>
      <body className={`${geist.className} ${geistMono.variable}`}>
        {children}
        <RedactedAnalytics />
      </body>
    </html>
  );
}
