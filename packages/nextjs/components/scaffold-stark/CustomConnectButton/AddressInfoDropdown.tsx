import { useRef, useState, useCallback } from "react";
import { NetworkOptions } from "./NetworkOptions";
import { Address } from "@starknet-react/chains";
import { useDisconnect, useNetwork } from "@starknet-react/core";
import {
  ArrowLeftEndOnRectangleIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ChevronDownIcon,
  DocumentDuplicateIcon,
} from "@heroicons/react/24/outline";
import { BlockieAvatar } from "../BlockieAvatar";
import { isENS } from "~~/components/common/Input";
import { useOutsideClick, useCopyToClipboard } from "~~/hooks/scaffold-stark";
import { useScaffoldStarkProfile } from "~~/hooks/scaffold-stark/useScaffoldStarkProfile";
import { truncateAddress } from "~~/utils/address";
import { clearStarknetSession } from "~~/utils/starknetSession";

type AddressInfoDropdownProps = {
  address: Address;
  blockExplorerAddressLink: string | undefined;
  displayName: string;
  ensAvatar?: string;
};

export const AddressInfoDropdown = ({
  address,
  ensAvatar,
  displayName,
  blockExplorerAddressLink,
}: AddressInfoDropdownProps) => {
  const { disconnect } = useDisconnect();
  const { copy, isCopied: addressCopied } = useCopyToClipboard();
  const { data: profile } = useScaffoldStarkProfile(address);
  const { chain } = useNetwork();
  const [selectingNetwork, setSelectingNetwork] = useState(false);
  const dropdownRef = useRef<HTMLDetailsElement>(null);
  const closeDropdown = () => {
    setSelectingNetwork(false);
    dropdownRef.current?.removeAttribute("open");
  };

  useOutsideClick(dropdownRef, closeDropdown);

  const handleCopyAddress = useCallback(() => {
    copy(address);
  }, [copy, address]);

  const handleDisconnect = useCallback(() => {
    disconnect();
    // Wipe `lastUsedConnector` so autoConnect won't silently re-bind the
    // same wallet on next refresh — user explicitly chose to log out.
    clearStarknetSession();
  }, [disconnect]);

  return (
    <>
      <details ref={dropdownRef} className="dropdown dropdown-end inline-block">
        <summary
          tabIndex={0}
          aria-label={`Account menu, ${profile?.name || truncateAddress(address)}`}
          className="flex min-h-9 min-w-8 cursor-pointer items-center justify-center rounded hover:bg-base-200 min-[390px]:gap-1.5 sm:gap-2"
        >
          <div className="flex-shrink-0">
            <BlockieAvatar address={address} size={24} ensImage={profile?.profilePicture || ensAvatar} />
          </div>
          <span className="hidden max-w-20 truncate text-xs font-medium min-[390px]:block sm:max-w-32 sm:text-sm">
            {isENS(displayName) ? displayName : profile?.name || truncateAddress(address)}
          </span>
          <ChevronDownIcon className="hidden size-4 text-base-content/70 sm:block" />
        </summary>
        <ul
          tabIndex={0}
          className="dropdown-content menu shadow-center shadow-accent bg-base-200 rounded-box z-[2] mt-2 gap-1 p-2"
        >
          <li className="border-b border-base-content/10 px-2 py-1 text-xs text-base-content/60 sm:hidden">
            <span className="whitespace-nowrap font-mono">{truncateAddress(address)}</span>
          </li>
          <NetworkOptions hidden={!selectingNetwork} />
          <li className={selectingNetwork ? "hidden" : ""}>
            <button
              onClick={handleCopyAddress}
              className="btn-sm flex gap-3 !rounded-xl py-3"
              type="button"
            >
              {addressCopied ? (
                <CheckCircleIcon className="ml-2 h-6 w-4 text-xl font-normal sm:ml-0" aria-hidden="true" />
              ) : (
                <DocumentDuplicateIcon className="ml-2 h-6 w-4 text-xl font-normal sm:ml-0" aria-hidden="true" />
              )}
              <span className="whitespace-nowrap">Copy address</span>
            </button>
          </li>
          {chain.network != "devnet" ? (
            <li className={selectingNetwork ? "hidden" : ""}>
              <button className="menu-item btn-sm flex gap-3 !rounded-xl py-3" type="button">
                <ArrowTopRightOnSquareIcon className="ml-2 h-6 w-4 sm:ml-0" />
                <a target="_blank" href={blockExplorerAddressLink} rel="noopener noreferrer" className="whitespace-nowrap">
                  View on Block Explorer
                </a>
              </button>
            </li>
          ) : null}

          <li className={selectingNetwork ? "hidden" : ""}>
            <button className="menu-item text-secondary-content btn-sm flex gap-3 !rounded-xl py-3" type="button" onClick={handleDisconnect}>
              <ArrowLeftEndOnRectangleIcon className="ml-2 h-6 w-4 sm:ml-0" /> <span>Disconnect</span>
            </button>
          </li>
        </ul>
      </details>
    </>
  );
};
