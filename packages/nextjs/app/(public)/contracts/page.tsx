import ContractsPageContent, { type NetworkDeployments } from "./ContractsPageContent";
import deployments from "~~/contracts/hardhat/deployedContracts";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";
import { getChainById } from "~~/utils/scaffold-eth/networks";

export const metadata = getMetadata({
  title: "Deployed Contract Addresses | Kapan Finance",
  description:
    "Look up Kapan router and protocol gateway addresses by EVM network and verify them on a block explorer.",
  canonicalPath: "/contracts",
});

// Only public addresses and explorer URLs cross the client boundary. Deployment ABIs stay on the server.
const networks: NetworkDeployments[] = Object.entries(deployments)
  .flatMap(([chainId, contracts]) => {
    const chain = getChainById(Number(chainId));
    if (!chain || chain.id === 31337) return [];
    return [
      {
        id: chain.id,
        name: chain.name,
        explorer: chain.blockExplorers?.default.url,
        contracts: Object.entries(contracts)
          .map(([name, { address }]) => ({ name, address }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      },
    ];
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export default function ContractsPage() {
  return <ContractsPageContent networks={networks} />;
}
