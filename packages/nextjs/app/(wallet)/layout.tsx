import "@rainbow-me/rainbowkit/styles.css";
import "@radix-ui/themes/styles.css";
import { QueryProvider } from "~~/app/providers/QueryProvider";
import { ScaffoldEthAppWithProviders } from "~~/components/ScaffoldEthAppWithProviders";
import { ThemeProvider } from "~~/components/ThemeProvider";

export default function WalletLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <QueryProvider>
        <ScaffoldEthAppWithProviders>{children}</ScaffoldEthAppWithProviders>
      </QueryProvider>
    </ThemeProvider>
  );
}
