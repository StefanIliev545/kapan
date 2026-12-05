import type { Metadata } from "next";
import MarketsPageContent from "./MarketsPageContent";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata: Metadata = getMetadata({
  title: "DeFi Lending Markets | Kapan Finance",
  description: "Compare supply and borrow rates by token, network and lending protocol. Browse markets before connecting a wallet.",
  canonicalPath: "/markets",
});

const MarketsPage = () => {
  return <MarketsPageContent />;
};

export default MarketsPage;
