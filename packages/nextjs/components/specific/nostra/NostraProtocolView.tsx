import { FC, useEffect } from "react";
import { ProtocolView } from "../../ProtocolView";
import { useSetProtocolTotals } from "~~/contexts/DashboardTotalsContext";
import { useAccount } from "~~/hooks/useAccount";
import { useNostraLendingPositions } from "~~/hooks/useNostraLendingPositions";

export const NostraProtocolView: FC = () => {
  const { viewingAddress, isViewingOtherAddress } = useAccount();
  const { suppliedPositions, borrowedPositions, hasLoadedOnce, error, retry } = useNostraLendingPositions();
  const setProtocolTotals = useSetProtocolTotals();

  useEffect(() => {
    if (!hasLoadedOnce) {
      return;
    }

    const totalSupplied = suppliedPositions.reduce((sum, position) => sum + position.balance, 0);
    const totalBorrowed = borrowedPositions.reduce(
      (sum, position) => sum + (position.balance < 0 ? -position.balance : 0),
      0,
    );

    setProtocolTotals("Nostra", totalSupplied, totalBorrowed);
  }, [borrowedPositions, hasLoadedOnce, setProtocolTotals, suppliedPositions]);

  return (
    <>
      {error && (
        <div role="alert" className="p-3 text-sm">
          Some Nostra data is unavailable.{" "}
          <button className="btn btn-sm" onClick={retry}>
            Retry
          </button>
        </div>
      )}
      <ProtocolView
        protocolName="Nostra"
        protocolIcon="/logos/nostra.svg"
        suppliedPositions={suppliedPositions}
        borrowedPositions={borrowedPositions}
        forceShowAll={!viewingAddress}
        networkType="starknet"
        disableMoveSupply
        disableLoop
        readOnly={isViewingOtherAddress}
        autoExpandOnPositions
        hasLoadedOnce={hasLoadedOnce}
      />
    </>
  );
};

export default NostraProtocolView;
