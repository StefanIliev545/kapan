import { describe, expect, it } from "vitest";
import { encodeAbiParameters, toEventSelector, type Hex } from "viem";
import { groupOrderLogs, orderManagers } from "../fillEvents";
import baseLegacy from "../../../../hardhat/deployments/base/KapanOrderManager.json";
import baseConditional from "../../../../hardhat/deployments/base/KapanConditionalOrderManager.json";

const hash = ("0x" + "1".repeat(64)) as Hex;
const tx = ("0x" + "2".repeat(64)) as Hex;

describe.each([
  { name: "ChunkExecuted", contract: baseLegacy },
  { name: "TriggerExecuted", contract: baseConditional },
])("$name", ({ name, contract }) => {
  const managers = orderManagers(8453);
  const manager = managers.find(item => item.address.toLowerCase() === contract.address.toLowerCase())!;
  it("uses the indexed fields and signatures from the deployed ABI", () => {
    for (const event of manager.events) {
      const deployed = contract.abi.find(item => item.type === "event" && item.name === event.name);
      expect(deployed?.inputs?.map(input => [input.type, "indexed" in input && input.indexed])).toEqual(
        event.inputs.map(input => [input.type, "indexed" in input && !!input.indexed]),
      );
    }
  });

  it("groups distinct executions in a transaction and discards duplicate and removed logs", () => {
    const event = manager.events.find(item => item.name === name)!;
    const log = {
      address: manager.address,
      topics: [toEventSelector(event), hash] as [Hex, Hex],
      data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], [1n, 10n, 4n]),
      transactionHash: tx, logIndex: 2, removed: false,
    };
    expect(groupOrderLogs(8453, [log, log, { ...log, logIndex: 3 }, { ...log, logIndex: 4, removed: true }]))
      .toEqual([{ hash: tx, orderHash: hash, sold: 20n, bought: 8n, hasFill: true }]);
    expect(groupOrderLogs(8453, [{ ...log, address: "0x0000000000000000000000000000000000000000" }])).toEqual([]);
  });
});
