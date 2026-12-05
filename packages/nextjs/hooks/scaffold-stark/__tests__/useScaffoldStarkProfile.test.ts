import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScaffoldStarkProfile } from "../useScaffoldStarkProfile";

const { network } = vi.hoisted(() => ({ network: { network: "mainnet" } }));
vi.mock("~~/scaffold.config", () => ({ default: { targetSNNetworks: [network] } }));

afterEach(() => {
  vi.unstubAllGlobals();
  network.network = "mainnet";
});

describe("useScaffoldStarkProfile", () => {
  it("resolves the name and avatar from the three profile endpoints", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ domain: "alice.stark" }))
      .mockResolvedValueOnce(Response.json({ id: "0x7b", domain: { domain: "alice.stark" } }))
      .mockResolvedValueOnce(Response.json({ image: "avatar.jpg" }));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useScaffoldStarkProfile("0x123"));
    await waitFor(() => expect(result.current.data).toEqual({ name: "alice.stark", profilePicture: "avatar.jpg" }));
    expect(fetch.mock.calls.map(([url]) => new URL(url).pathname)).toEqual(["/addr_to_domain", "/domain_to_data", "/uri"]);
    expect(fetch.mock.calls[2][0]).toContain("id=123");
  });

  it.each([undefined, "" as `0x${string}`])("handles empty address %s without a network request", address => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useScaffoldStarkProfile(address));
    expect(result.current).toEqual({ data: { name: "", profilePicture: "" }, isLoading: false });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("skips unsupported networks", () => {
    network.network = "testnet";
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => useScaffoldStarkProfile("0x123"));
    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.isLoading).toBe(false);
  });

  it("clears the loading state after an API failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
    const { result } = renderHook(() => useScaffoldStarkProfile("0x123"));
    await waitFor(() => expect(result.current).toEqual({ data: { name: "", profilePicture: "" }, isLoading: false }));
  });

  it("cancels the previous wallet's request on disconnect", () => {
    const fetch = vi.fn().mockReturnValue(new Promise(() => undefined));
    vi.stubGlobal("fetch", fetch);
    const view = renderHook(({ address }: { address?: `0x${string}` }) => useScaffoldStarkProfile(address), {
      initialProps: { address: "0x123" },
    });
    const signal = fetch.mock.calls[0][1].signal;
    view.rerender({ address: undefined });
    expect(signal.aborted).toBe(true);
    expect(view.result.current.isLoading).toBe(false);
  });
});
