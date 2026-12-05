import type { Metadata } from "next";
import localFont from "next/font/local";
import { RedactedAnalytics } from "~~/components/RedactedAnalytics";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import "~~/styles/globals.css";

const baseMetadata = getMetadata({
  title: "Kapan Finance | Manage Your DeFi Positions",
  description:
    "View, compare, and manage your lending and borrowing positions across Aave, Compound, Morpho, and Venus — on Arbitrum, Base, Ethereum and more. See the best rates and act on them in one place.",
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
