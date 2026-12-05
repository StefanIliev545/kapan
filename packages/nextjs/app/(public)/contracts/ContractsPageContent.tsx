"use client";

import { type ChangeEvent, type MouseEvent, useCallback, useState } from "react";
import { useCopyToClipboard } from "~~/hooks/common/useCopyToClipboard";

export interface NetworkDeployments {
  id: number;
  name: string;
  explorer?: string;
  contracts: { name: string; address: string }[];
}

export default function ContractsPageContent({ networks }: { networks: NetworkDeployments[] }) {
  const [selected, setSelected] = useState(1);
  const network = networks.find(item => item.id === selected) ?? networks[0];
  const { copy, status, reset } = useCopyToClipboard();
  const [lastAddress, setLastAddress] = useState("");
  const changeNetwork = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSelected(Number(event.currentTarget.value));
    reset();
  }, [reset]);
  const copyAddress = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const address = event.currentTarget.value;
    setLastAddress(address);
    void copy(address);
  }, [copy]);

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-12">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Deployed contracts</h1>
      <p className="text-base-content/80 mt-4 leading-relaxed">
        Look up Kapan routers and gateways on supported EVM networks.
      </p>
      {network && (
        <>
          <label className="mt-6 flex w-fit flex-col gap-2 text-sm font-medium">
            Network
            <select
              className="select select-bordered"
              value={network.id}
              onChange={changeNetwork}
            >
              {networks.map(item => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Kapan deployment addresses on {network.name}</caption>
              <thead className="border-base-content/20 border-y">
                <tr>
                  <th scope="col" className="py-3 pr-4">
                    Contract
                  </th>
                  <th scope="col">Address</th>
                </tr>
              </thead>
              <tbody className="divide-base-content/10 divide-y">
                {network.contracts.map(row => (
                  <tr key={row.name}>
                    <th scope="row" className="py-3 pr-4 font-medium">
                      {row.name}
                    </th>
                    <td className="py-2">
                      {network.explorer ? (
                        <a
                          className="text-primary break-all font-mono text-xs underline underline-offset-2"
                          href={`${network.explorer}/address/${row.address}`}
                        >
                          {row.address}
                        </a>
                      ) : (
                        <span className="break-all font-mono text-xs">{row.address}</span>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs ml-1"
                        aria-label={`Copy ${row.name} address`}
                        value={row.address}
                        onClick={copyAddress}
                      >
                        {lastAddress === row.address && status === "copied" ? "Copied" : "Copy"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p role="status" className="mt-3 text-sm">
            {status === "copied" && "Address copied."}
            {status === "error" && "Clipboard unavailable. Select the address to copy it."}
          </p>
        </>
      )}
    </div>
  );
}
