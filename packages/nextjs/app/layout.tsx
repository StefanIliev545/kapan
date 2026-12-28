import "@rainbow-me/rainbowkit/styles.css";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Familjen_Grotesk, Figtree, Geist, Geist_Mono } from "next/font/google";
import { ScaffoldEthAppWithProviders } from "~~/components/ScaffoldEthAppWithProviders";
import { ThemeProvider } from "~~/components/ThemeProvider";
import "~~/styles/globals.css";
import "~~/styles/kapan-app.css";
import "@radix-ui/themes/styles.css";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import { QueryProvider } from "~~/app/providers/QueryProvider";
import { RedactedAnalytics } from "~~/components/RedactedAnalytics";
import { APP_THEME_INLINE_SCRIPT } from "~~/utils/appTheme";

const baseMetadata = getMetadata({
  title: "Kapan Finance | Manage Your DeFi Positions",
  description:
    "View, compare, and manage your lending and borrowing positions across Aave, Compound, Morpho, and Venus — on Arbitrum, Base, Ethereum and more. See the best rates and act on them in one place.",
});

export const metadata: Metadata = {
  ...baseMetadata,
};

// No maximumScale: capping it blocks pinch zoom on phones (docs/redesign/HANDOFF.md, "Accessibility").
export const viewport = {
  width: "device-width",
  initialScale: 1,
};

const geist = Geist({ subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ subsets: ["latin"], display: "swap", variable: "--font-geist-mono" });
// App redesign type: Familjen Grotesk for headings and headline numbers, Figtree for everything else.
// Only the `kapan-app` theme reads these variables (styles/kapan-app.css); the landing page keeps Geist.
// They go on <html>, next to the `.kapan-app` class, because --k-display / --k-body are defined there.
const familjen = Familjen_Grotesk({ subsets: ["latin"], display: "swap", variable: "--font-familjen" });
const figtree = Figtree({ subsets: ["latin"], display: "swap", variable: "--font-figtree" });

// Static object for dangerouslySetInnerHTML to avoid creating new object on each render
// Picks `kapan-app` for the app's own routes and `kapan` for the landing page before first paint.
const themeScript = { __html: APP_THEME_INLINE_SCRIPT };

// NOTE: this layout must stay free of dynamic functions (headers()/cookies()) — using them here
// opts EVERY route into per-request dynamic rendering, which blocks SSG/ISR for the programmatic
// /rates pages. Host detection now happens client-side in ScaffoldEthAppWithProviders.
const ScaffoldEthApp = ({ children }: { children: React.ReactNode }) => {
  return (
    <html lang="en" suppressHydrationWarning data-theme="kapan" className={`dark ${familjen.variable} ${figtree.variable}`}>
      <head>
        {/* Preconnect to external APIs - saves 100-300ms per connection */}
        <link rel="preconnect" href="https://blue-api.morpho.org" />
        <link rel="preconnect" href="https://api.coingecko.com" />
        <link rel="preconnect" href="https://api.1inch.io" />
        <link rel="preconnect" href="https://api-v2.pendle.finance" />
        <link rel="preconnect" href="https://yields.llama.fi" />
        <link rel="dns-prefetch" href="https://blue-api.morpho.org" />
        <link rel="dns-prefetch" href="https://api.coingecko.com" />
        <link rel="dns-prefetch" href="https://api.1inch.io" />
        
        {/* Inline script: set the right theme (landing or app) before first paint, see utils/appTheme.ts */}
        <script dangerouslySetInnerHTML={themeScript} />
      </head>
      <body className={`${geist.className} ${geistMono.variable}`}>
        <ThemeProvider>
          <QueryProvider>
            <ScaffoldEthAppWithProviders>
              {children}
            </ScaffoldEthAppWithProviders>
          </QueryProvider>
        </ThemeProvider>
        <SpeedInsights />
        <RedactedAnalytics />
      </body>
    </html>
  );
};

export default ScaffoldEthApp;
