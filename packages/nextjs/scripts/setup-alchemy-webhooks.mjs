import { Alchemy, Network, WebhookType } from "alchemy-sdk";
import { readFile } from "node:fs/promises";

const networks = [
  [1, "mainnet", Network.ETH_MAINNET], [42161, "arbitrum", Network.ARB_MAINNET], [8453, "base", Network.BASE_MAINNET],
  [10, "optimism", Network.OPT_MAINNET], [59144, "linea", Network.LINEA_MAINNET],
];

async function main() {
  const authToken = process.env.NEXT_ALCHEMY_AUTH_TOKEN;
  const appId = process.env.ALCHEMY_APP_ID;
  if (!authToken || !appId) throw new Error("Set NEXT_ALCHEMY_AUTH_TOKEN and ALCHEMY_APP_ID.");
  const alchemy = new Alchemy({ authToken, apiKey: process.env.ALCHEMY_API_KEY || process.env.NEXT_PUBLIC_ALCHEMY_API_KEY });
  const { webhooks } = await alchemy.notify.getAllWebhooks();
  for (const [chainId, directory, network] of networks) {
    const addresses = [];
    for (const manager of ["KapanOrderManager", "KapanConditionalOrderManager"]) {
      const file = new URL(`../../hardhat/deployments/${directory}/${manager}.json`, import.meta.url);
      try {
        const { address } = JSON.parse(await readFile(file, "utf8"));
        if (!/^0x[0-9a-f]{40}$/i.test(address)) throw new Error(`Invalid deployment address for ${manager}.`);
        addresses.push(address);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    if (!addresses.length) continue;
    const url = new URL(process.env.ORDER_FILL_WEBHOOK_URL || "https://kapan.finance/api/webhooks/order-fill");
    url.searchParams.set("chainId", String(chainId));
    const query = `{ block { number logs(filter: { addresses: ${JSON.stringify(addresses)} }) { index } } }`;
    const existing = webhooks.find(hook => hook.type === WebhookType.GRAPHQL && hook.url === url.href && hook.network === network);
    if (existing) {
      const current = await alchemy.notify.getGraphqlQuery(existing.id);
      if (current.graphqlQuery.replace(/\s/g, "") !== query.replace(/\s/g, "")) {
        throw new Error(`The query for webhook ${existing.id} differs. Review its manager addresses in Alchemy.`);
      }
    } else {
      await alchemy.notify.createWebhook(url.href, WebhookType.GRAPHQL, {
        name: `Kapan order events ${chainId}`, graphqlQuery: query, network, appId, skipEmptyMessages: true,
      });
    }
    console.log(`Chain ${chainId}: configure ALCHEMY_WEBHOOK_SIGNING_KEY_${chainId} from the webhook's signing key in Alchemy.`);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Webhook setup failed.");
  process.exitCode = 1;
});
