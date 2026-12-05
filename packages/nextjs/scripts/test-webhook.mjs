import { createHmac } from "node:crypto";

async function main() {
  const key = process.env.ALCHEMY_WEBHOOK_SIGNING_KEY_42161 || process.env.ALCHEMY_WEBHOOK_SIGNING_KEY;
  if (!key) throw new Error("Set the Arbitrum webhook signing key before running the smoke test.");
  const url = new URL("/api/webhooks/order-fill", process.env.WEBHOOK_TEST_URL || "http://localhost:3000");
  const body = JSON.stringify({ type: "ADDRESS_ACTIVITY", event: { network: "ARB_MAINNET", activity: [] } });
  const signature = createHmac("sha256", key).update(body).digest("hex");
  const response = await fetch(url, { method: "POST", headers: {
    "content-type": "application/json", "x-alchemy-signature": signature,
  }, body });
  if (!response.ok) throw new Error(`Webhook returned HTTP ${response.status}.`);
  console.log("The signed notification was accepted.");
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : "Webhook test failed.");
  process.exitCode = 1;
});
