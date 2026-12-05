import { ReferralDropdownSection } from "../ReferralDropdownSection";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReferralProvider } from "~~/contexts/ReferralContext";
import { REFERRAL_CODE_STORAGE_KEY } from "~~/utils/referralCode";
import { buildReferralMessage } from "~~/utils/referralConsent";

const wallet = "0x00000000000000000000000000000000000000a1";
const referrer = "0x00000000000000000000000000000000000000b2";
const code = "KAP-ABCD-EFGH";
const acceptLabel = "Accept referral";

const account = vi.hoisted(() => ({ address: "", isConnected: true, chainId: 8453 }));
const sign = vi.hoisted(() => vi.fn());
vi.mock("wagmi", () => ({
  useAccount: () => account,
  useConfig: () => ({}),
  useSignMessage: () => ({ signMessageAsync: sign }),
}));
vi.mock("@wagmi/core", () => ({ getAccount: () => account }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

function mockApi(initialReferrer: string | null = null) {
  let referredBy = initialReferrer;
  const post = vi.fn((body: Record<string, unknown>) => body);
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.startsWith("/api/referral/code?")) return Response.json({ code: null });
    if (path.startsWith("/api/referral/stats?")) return Response.json({ referredBy, totalReferrals: 0 });
    if (path.startsWith("/api/referral/validate?")) return Response.json({ valid: true, referrerAddress: referrer });
    if (path === "/api/referral/register" && init?.method === "POST") {
      post(JSON.parse(String(init.body)));
      referredBy = referrer;
      return Response.json({ registered: true, referrerAddress: referrer }, { status: 201 });
    }
    throw new Error(`Unexpected referral request: ${path}`);
  });
  vi.stubGlobal("fetch", fetcher);
  return post;
}

function renderReferralMenu() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const app = () => (
    <QueryClientProvider client={client}>
      <ReferralProvider>
        <ReferralDropdownSection />
      </ReferralProvider>
    </QueryClientProvider>
  );
  const view = render(app());
  return () => view.rerender(app());
}

async function acceptButton() {
  const button = await screen.findByRole("button", { name: acceptLabel });
  await waitFor(() => expect(button).toBeEnabled());
  return button;
}

beforeEach(() => {
  window.history.replaceState(null, "", `/app?network=base&ref=${code}`);
  localStorage.clear();
  Object.assign(account, { address: wallet, isConnected: true, chainId: 8453 });
  sign.mockReset().mockResolvedValue("0x1234");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("referral consent", () => {
  it("only requests a signature after explicit acceptance and sends the exact signed fields once", async () => {
    const post = mockApi();
    account.isConnected = false;
    const rerender = renderReferralMenu();
    await screen.findByRole("button", { name: acceptLabel });
    account.isConnected = true;
    rerender();
    const button = await acceptButton();
    expect(sign).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(sign).toHaveBeenCalledTimes(1);
    const payload = post.mock.calls[0][0];
    expect(payload).toEqual({
      refereeWallet: wallet,
      referralCode: code,
      chainId: 8453,
      signature: "0x1234",
      expiresAt: expect.any(Number),
    });
    expect(sign).toHaveBeenCalledWith({
      account: wallet,
      message: buildReferralMessage({ wallet, code, chainId: 8453, expiresAt: Number(payload.expiresAt) }),
    });
    expect(Number(payload.expiresAt)).toBeGreaterThan(Math.floor(Date.now() / 1000));
    await waitFor(() => expect(localStorage.getItem(REFERRAL_CODE_STORAGE_KEY)).toBeNull());
    expect(window.location.search).toBe("?network=base");
  });

  it("keeps the invitation available when a user declines and retries", async () => {
    const post = mockApi();
    sign.mockRejectedValueOnce(new Error("Rejected by user"));
    renderReferralMenu();
    fireEvent.click(await acceptButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Wallet signature was not completed");
    expect(post).not.toHaveBeenCalled();
    expect(localStorage.getItem(REFERRAL_CODE_STORAGE_KEY)).toBe(code);
    fireEvent.click(await acceptButton());
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  });

  it("does not submit a signature after the active wallet changes", async () => {
    const post = mockApi();
    let finish!: (signature: string) => void;
    sign.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const rerender = renderReferralMenu();
    fireEvent.click(await acceptButton());
    await waitFor(() => expect(sign).toHaveBeenCalled());
    account.address = referrer;
    rerender();
    await act(async () => finish("0x1234"));
    await acceptButton();
    expect(post).not.toHaveBeenCalled();
    expect(localStorage.getItem(REFERRAL_CODE_STORAGE_KEY)).toBe(code);
  });

  it("dismisses a captured referral without signing and keeps the remaining URL filters", async () => {
    const post = mockApi();
    renderReferralMenu();
    await acceptButton();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(window.location.search).toBe("?network=base");
    expect(localStorage.getItem(REFERRAL_CODE_STORAGE_KEY)).toBeNull();
    expect(screen.queryByRole("button", { name: acceptLabel })).toBeNull();
    expect(sign).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("rejects the connected wallet’s own code before asking it to sign", async () => {
    account.address = referrer;
    const post = mockApi();
    renderReferralMenu();
    fireEvent.click(await acceptButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a referral code from a different wallet");
    expect(sign).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("disables acceptance on an unsupported network", async () => {
    account.chainId = 999;
    const post = mockApi();
    renderReferralMenu();
    expect(await screen.findByRole("button", { name: acceptLabel })).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a supported EVM network");
    expect(sign).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("shows a previously recorded association without requesting a new signature", async () => {
    const post = mockApi(referrer);
    renderReferralMenu();
    await screen.findByText("Referred by:");
    expect(screen.queryByRole("button", { name: acceptLabel })).toBeNull();
    expect(sign).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });
});
