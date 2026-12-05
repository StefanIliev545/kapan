import { useCallback } from "react";
import { NetworkOptions } from "./NetworkOptions";
import { ArrowLeftOnRectangleIcon, ChevronDownIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useEvmDisconnect } from "~~/components/wallet/useEvmDisconnect";

export const WrongNetworkDropdown = () => {
  const { disconnect, pending } = useEvmDisconnect();

  const handleDisconnect = useCallback(() => {
    disconnect();
  }, [disconnect]);

  return (
    <div className="dropdown dropdown-end">
      <label tabIndex={0} className="btn btn-error btn-sm dropdown-toggle gap-1">
        <ExclamationTriangleIcon aria-hidden="true" className="size-4 sm:hidden" />
        <span className="sr-only sm:not-sr-only">Wrong network</span>
        <ChevronDownIcon className="hidden size-4 sm:block" />
      </label>
      <ul
        tabIndex={0}
        className="dropdown-content menu shadow-center shadow-accent bg-base-200 rounded-box mt-1 gap-1 p-2"
      >
        <NetworkOptions />
        <li>
          <button
            className="menu-item text-error btn-sm flex gap-3 !rounded-xl py-3"
            type="button"
            onClick={handleDisconnect}
            disabled={pending}
          >
            <ArrowLeftOnRectangleIcon className="ml-2 h-6 w-4 sm:ml-0" />
            <span>Disconnect</span>
          </button>
        </li>
      </ul>
    </div>
  );
};
