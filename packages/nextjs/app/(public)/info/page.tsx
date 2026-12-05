import InfoPageContent from "./InfoPageContent";
import type { Metadata } from "next";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata: Metadata = getMetadata({
  title: "DeFi Portfolio Guide | Kapan Finance",
  description:
    "Learn how to explore lending markets, review positions, manage collateral and debt, and set conditional orders with Kapan Finance.",
  canonicalPath: "/info",
});

export default function InfoPage() {
  return <InfoPageContent />;
}
