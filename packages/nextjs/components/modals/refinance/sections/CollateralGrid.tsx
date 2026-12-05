import { memo, useCallback } from "react";
import Image from "next/image";
import { formatUnits } from "viem";
import { addrKey } from "~~/utils/address";
import { CollateralAmountInputStyled } from "../../common/CollateralAmountInput";
import { LoadingSpinner } from "../../../common/Loading";
import { useCollateralState, useMorphoState, useEulerState, type PreSelectedCollateralItem } from "../RefinanceContext";

import type { Collateral } from "../../common/useRefinanceTypes";

export type { PreSelectedCollateralItem } from "../RefinanceContext";

const dollarAmount = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });
const tokenAmount = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

type CollateralTileProps = {
  collateral: Collateral;
  isAdded: boolean;
  isExpanded: boolean;
  supported: boolean | undefined;
  morphoHasOtherSelected: boolean;
  isMorphoSelected?: boolean;
  onRemove?: (address: string) => void;
  addedAmount?: string;
  getUsdValue: (address: string, amount: string) => number | null;
  tempAmount: string;
  onTileClick: (address: string) => void;
  onInputChange: (val: string) => void;
  onMaxClick: (rawBalance: bigint, decimals: number) => void;
  onConfirm: (address: string, balance: number) => void;
};

const CollateralTile = memo<CollateralTileProps>(({
  collateral,
  isAdded,
  isExpanded,
  supported,
  morphoHasOtherSelected,
  isMorphoSelected,
  onRemove,
  addedAmount,
  getUsdValue,
  tempAmount,
  onTileClick,
  onInputChange,
  onMaxClick,
  onConfirm,
}) => {
  const c = collateral;
  const addedUsd = addedAmount ? getUsdValue(c.address, addedAmount) : null;

  const editable = supported === true && c.balance > 0 && !morphoHasOtherSelected;
  const showSelected = isAdded && supported === true;
  const status = supported === undefined ? "Support unavailable"
    : !supported ? (isMorphoSelected ? "No market" : "Not supported")
    : showSelected ? "Selected" : null;

  const handleMaxClick = useCallback(() => {
    onMaxClick(c.rawBalance, c.decimals);
  }, [c.rawBalance, c.decimals, onMaxClick]);

  const handleConfirm = useCallback(() => {
    onConfirm(c.address, c.balance);
  }, [c.address, c.balance, onConfirm]);

  return (
    <div className={`min-w-0 rounded-lg border p-2 ${isExpanded && editable ? "col-span-full" : ""} ${showSelected ? "border-success/60" : "border-base-300"}`}>
      <button
        type="button"
        onClick={() => onTileClick(c.address)}
        disabled={!editable}
        aria-expanded={editable && isExpanded}
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded px-1 py-1 text-left enabled:hover:bg-base-200 disabled:cursor-default"
      >
        <span className="relative size-6 shrink-0">
          <Image src={c.icon} alt="" fill className="rounded-full" />
        </span>
        <span className="font-medium">{c.symbol}</span>
        <span className="text-base-content/75 ml-auto text-sm">
          {addedAmount
            ? addedUsd === null
              ? `${addedAmount} ${c.symbol}`
              : dollarAmount.format(addedUsd)
            : tokenAmount.format(c.balance)}
        </span>
        {status && (
          <span className={`basis-full text-xs ${showSelected ? "text-success" : "text-base-content/75"}`}>{status}</span>
        )}
      </button>
      {isAdded && onRemove && (
        <button type="button" onClick={() => onRemove(c.address)} aria-label={`Remove ${c.symbol} collateral`}
          className="text-base-content/75 mt-1 px-1 text-xs underline underline-offset-2">Remove</button>
      )}
      {isExpanded && editable && (
        <CollateralAmountInputStyled
          variant="expanded"
          value={tempAmount}
          onChange={onInputChange}
          onMaxClick={handleMaxClick}
          onConfirm={handleConfirm}
          rawBalance={c.rawBalance}
          decimals={c.decimals}
          balance={c.balance}
        />
      )}
    </div>
  );
});
CollateralTile.displayName = "CollateralTile";

/* ------------------------------ Collateral Grid ------------------------------ */

export type CollateralGridProps = {
  /** Available collaterals */
  collaterals: Collateral[];
  /** Whether collaterals are loading */
  isLoadingCollaterals: boolean;
  /** Map of supported collaterals by address key */
  effectiveSupportedMap: Record<string, boolean>;
  /** Map of added collateral amounts by address key */
  addedCollaterals: Record<string, string>;
  /** Currently expanded collateral address key */
  expandedCollateral: string | null;
  /** Temporary amount input value */
  tempAmount: string;
  /** Callback to update temp amount */
  setTempAmount: (value: string) => void;
  /** Callback to track if max was clicked */
  setTempIsMax: (value: boolean) => void;
  /** Callback when collateral tile is clicked */
  onCollateralTileClick: (address: string) => void;
  /** Callback when collateral is added/confirmed */
  onAddCollateral: (address: string, balance: number) => void;
  onRemoveCollateral?: (address: string) => void;
  /** Whether collateral is fixed by the source position */
  disableCollateralSelection?: boolean;
  /** Pre-selected collaterals from the source position */
  preSelectedCollaterals?: PreSelectedCollateralItem[];
  /** Function to get USD value for a token amount */
  getUsdValue: (address: string, amount: string) => number | null;
  /** Whether Morpho protocol is selected */
  isMorphoSelected?: boolean;
  /** Morpho-specific supported collaterals map */
  morphoSupportedCollaterals?: Record<string, boolean>;
  /** Whether Euler protocol is selected */
  isEulerSelected?: boolean;
  /** Euler-specific supported collaterals map */
  eulerSupportedCollaterals?: Record<string, boolean>;
};

function CollateralChoices({
  collaterals, isLoadingCollaterals, effectiveSupportedMap, addedCollaterals, expandedCollateral,
  tempAmount, setTempAmount, setTempIsMax, onCollateralTileClick, onAddCollateral, onRemoveCollateral,
  disableCollateralSelection, preSelectedCollaterals, getUsdValue,
  isMorphoSelected, morphoSupportedCollaterals, isEulerSelected, eulerSupportedCollaterals,
}: CollateralGridProps) {
  const supportMap = isMorphoSelected ? morphoSupportedCollaterals : isEulerSelected ? eulerSupportedCollaterals : effectiveSupportedMap;
  const onInputChange = useCallback((amount: string) => {
    setTempIsMax(false);
    setTempAmount(amount);
  }, [setTempIsMax, setTempAmount]);
  const onMaxClick = useCallback((balance: bigint, decimals: number) => {
    setTempIsMax(true);
    setTempAmount(formatUnits(balance, decimals));
  }, [setTempIsMax, setTempAmount]);

  // Filter collaterals if using pre-selected mode
  const displayedCollaterals = disableCollateralSelection && preSelectedCollaterals && preSelectedCollaterals.length > 0
    ? collaterals.filter(c =>
      preSelectedCollaterals.some(pc => addrKey(pc.token) === addrKey(c.address)),
    )
    : collaterals;

  return (
    <div className="space-y-2">
      <h3 className="font-medium">Collateral to move</h3>
      {disableCollateralSelection && preSelectedCollaterals?.length ? (
        <p className="text-base-content/70 text-sm">This position fixes the collateral type. Choose how much to move.</p>
      ) : isMorphoSelected ? (
        <p className="text-base-content/70 text-sm">Choose one collateral asset to see matching Morpho markets.</p>
      ) : null}
      <div className="grid gap-2 sm:grid-cols-2">
        {isLoadingCollaterals ? (
          <div className="col-span-full flex items-center justify-center py-6">
            <LoadingSpinner size="md" />
          </div>
        ) : (
          displayedCollaterals.map(c => {
            const key = addrKey(c.address);
            const supported = supportMap?.[key];
            const isAdded = Boolean(addedCollaterals[key]);
            const isExpanded = expandedCollateral === key;

            // For Morpho, only allow one collateral to be selected
            const morphoHasOtherSelected = Boolean(
              isMorphoSelected &&
              Object.keys(addedCollaterals).length > 0 &&
              !isAdded
            );

            return (
              <CollateralTile
                key={c.address}
                collateral={c}
                isAdded={isAdded}
                isExpanded={isExpanded}
                supported={supported}
                morphoHasOtherSelected={morphoHasOtherSelected}
                isMorphoSelected={isMorphoSelected}
                onRemove={disableCollateralSelection ? undefined : onRemoveCollateral}
                addedAmount={addedCollaterals[key]}
                getUsdValue={getUsdValue}
                tempAmount={tempAmount}
                onTileClick={onCollateralTileClick}
                onInputChange={onInputChange}
                onMaxClick={onMaxClick}
                onConfirm={onAddCollateral}
              />
            );
          })
        )}
      </div>
    </div>
  );
}

function ConnectedCollateralGrid() {
  const collateral = useCollateralState();
  const morpho = useMorphoState();
  const euler = useEulerState();
  return (
    <CollateralChoices
      {...collateral}
      isLoadingCollaterals={collateral.isLoading}
      disableCollateralSelection={collateral.disableSelection}
      onCollateralTileClick={collateral.onTileClick}
      isMorphoSelected={morpho.isSelected}
      morphoSupportedCollaterals={morpho.supportedCollaterals}
      isEulerSelected={euler.isSelected}
      eulerSupportedCollaterals={euler.supportedCollaterals}
    />
  );
}

export function CollateralGrid(props: CollateralGridProps | { collaterals?: undefined }) {
  return props.collaterals ? <CollateralChoices {...props} /> : <ConnectedCollateralGrid />;
}
