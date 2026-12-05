import { useSyncExternalStore } from "react";
import { visitCampaign } from "~~/utils/campaign";
import { REFERRAL_CODE_STORAGE_KEY, formatReferralCode, isValidReferralCode } from "~~/utils/referralCode";

type AppLocation = Pick<Location, "protocol" | "hostname" | "host"> & Partial<Pick<Location, "search">>;

function appDestination(location?: AppLocation): string {
  if (location?.hostname === "kapan.finance" || location?.hostname === "www.kapan.finance") {
    return "https://app.kapan.finance";
  }

  if (location?.hostname === "app.kapan.finance") {
    return `${location.protocol}//${location.host}`;
  }

  return "/app";
}

export function resolveAppUrl(location?: AppLocation, storedReferral?: string | null): string {
  const destination = appDestination(location);
  const fromUrl = new URLSearchParams(location?.search).get("ref");
  const referral = [fromUrl, storedReferral].find((code): code is string => !!code && isValidReferralCode(code));
  const params = visitCampaign(location?.search ?? "");
  if (referral) params.set("ref", formatReferralCode(referral));
  return params.size ? `${destination}?${params}` : destination;
}

function browserAppUrl() {
  let storedReferral: string | null = null;
  try {
    storedReferral = window.localStorage.getItem(REFERRAL_CODE_STORAGE_KEY);
  } catch {
    // Storage can be unavailable in private browsing. The current URL still works.
  }
  return resolveAppUrl(window.location, storedReferral);
}

function subscribeToLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener("storage", onChange);
  };
}

const serverAppUrl = () => "/app";

/** Keep the server-rendered link valid during hydration, then use the current host and referral. */
export const useAppUrl = () => useSyncExternalStore(subscribeToLocation, browserAppUrl, serverAppUrl);
