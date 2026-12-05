import { type PropsWithChildren } from "react";
import { useUniswapPositions } from "../useUniswapPositions";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ v3: vi.fn(), v4: vi.fn(), client: {} }));
vi.mock("wagmi", () => ({ usePublicClient: () => mocks.client }));
vi.mock("~~/utils/uniswapV3", () => ({ isUniswapV3Supported: () => true, fetchUniswapV3Positions: mocks.v3 }));
vi.mock("~~/utils/uniswapV4", () => ({ isUniswapV4Supported: () => true, fetchUniswapV4Positions: mocks.v4 }));
afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps V3 positions visible and marks V4 unavailable when enumeration lacks credentials", async () => {
  const position = { tokenId: "1", closed: false };
  mocks.v3.mockResolvedValue([position]);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ error: "unavailable" }, { status: 503 })));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: PropsWithChildren) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result, unmount } = renderHook(() => useUniswapPositions(1, `0x${"a".repeat(40)}`), { wrapper });
  await waitFor(() => expect(result.current.hasLoadedOnce).toBe(true));
  expect(result.current.positions).toEqual([position]);
  expect(result.current.unavailable).toBe("V4");
  expect(mocks.v4).not.toHaveBeenCalled();
  unmount();
  client.clear();
});
