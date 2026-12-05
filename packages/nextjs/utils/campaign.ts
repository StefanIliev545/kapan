// Fixed campaign tags keep user-supplied identifiers out of analytics and app links.
const campaignTags: Record<string, readonly string[]> = {
  utm_source: ["x", "discord", "telegram", "github", "blog", "partner", "newsletter"],
  utm_medium: ["social", "community", "email", "referral", "editorial", "organic", "partner", "video"],
  utm_campaign: ["base-usdc", "starknet-pools", "rate-comparison", "position-review", "conditional-orders"],
};

const campaignStorageKey = "kapan_campaign";

export function approvedCampaign(search: string): URLSearchParams {
  const params = new URLSearchParams(search);
  const approved = new URLSearchParams();
  for (const [key, values] of Object.entries(campaignTags)) {
    const value = params.get(key);
    if (value && values.includes(value)) approved.set(key, value);
  }
  return approved;
}

export function visitCampaign(search: string): URLSearchParams {
  const current = approvedCampaign(search);
  if (current.size || typeof window === "undefined") return current;
  try {
    return approvedCampaign(window.sessionStorage.getItem(campaignStorageKey) ?? "");
  } catch {
    return current;
  }
}

export function rememberCampaign(search: string) {
  const current = approvedCampaign(search);
  if (current.size) {
    try {
      window.sessionStorage.setItem(campaignStorageKey, current.toString());
    } catch {
      // The tagged visit can still be attributed when browser storage is disabled.
    }
  }
}
