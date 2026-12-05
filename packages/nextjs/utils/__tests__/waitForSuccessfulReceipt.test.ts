import { describe, expect, it, vi } from "vitest";
import { waitForSuccessfulReceipt } from "../waitForSuccessfulReceipt";

describe("wallet transaction receipts", () => {
  const options = { hash: "0xab" as const };
  it("preserves logs on success and rejects a mined revert", async () => {
    const receipt = { status: "success", logs: ["transfer"] };
    const waitForTransactionReceipt = vi.fn().mockResolvedValueOnce(receipt).mockResolvedValueOnce({ status: "reverted" });
    await expect(waitForSuccessfulReceipt({ waitForTransactionReceipt }, options)).resolves.toBe(receipt);
    await expect(waitForSuccessfulReceipt({ waitForTransactionReceipt }, options)).rejects.toThrow("reverted");
  });

  it.each(["repriced", "replaced", "cancelled"])("handles %s transactions", async reason => {
    const waitForTransactionReceipt = vi.fn(({ onReplaced }) => {
      onReplaced({ reason });
      return Promise.resolve({ status: "success" });
    });
    const result = waitForSuccessfulReceipt({ waitForTransactionReceipt }, options);
    if (reason === "repriced") await expect(result).resolves.toEqual({ status: "success" });
    else await expect(result).rejects.toThrow(reason);
  });
});
