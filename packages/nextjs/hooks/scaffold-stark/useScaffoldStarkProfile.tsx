import { useEffect, useState } from "react";
import type { Address } from "@starknet-react/chains";
import type { StarkProfile } from "starknet";
import scaffoldConfig from "~~/scaffold.config";

const emptyProfile = { name: "", profilePicture: "" };
const supportedNetworks = new Set(["mainnet", "sepolia", "devnet"]);
const baseUrl = "https://api.starknet.id";

async function readProfileJson(path: string, signal?: AbortSignal) {
  const response = await fetch(`${baseUrl}/${path}`, { signal });
  if (!response.ok) throw new Error(`Profile lookup returned ${response.status}`);
  return response.json();
}

export async function fetchProfileFromApi(address: string, signal?: AbortSignal): Promise<StarkProfile> {
  try {
    const { domain } = await readProfileJson(`addr_to_domain?addr=${encodeURIComponent(address)}`, signal);
    if (!domain) return emptyProfile;
    const profile = await readProfileJson(`domain_to_data?domain=${encodeURIComponent(domain)}`, signal);
    const id = BigInt(profile.id).toString();
    const { image } = await readProfileJson(`uri?id=${id}`, signal);
    return { name: profile.domain.domain, profilePicture: image };
  } catch {
    return emptyProfile;
  }
}

export function useScaffoldStarkProfile(address: Address | undefined) {
  const network = scaffoldConfig.targetSNNetworks[0]?.network;
  const enabled = !!address && supportedNetworks.has(network);
  const [result, setResult] = useState<{ address: Address; profile: StarkProfile }>();

  useEffect(() => {
    if (!address || !enabled) return;
    const controller = new AbortController();
    void fetchProfileFromApi(address, controller.signal).then(profile => {
      if (!controller.signal.aborted) setResult({ address, profile });
    });
    return () => controller.abort();
  }, [address, enabled]);

  if (!enabled) return { data: emptyProfile, isLoading: false };
  if (result?.address === address && result) return { data: result.profile, isLoading: false };
  return { data: undefined, isLoading: true };
}
