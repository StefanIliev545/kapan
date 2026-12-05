import { parsePTToken } from "~~/hooks/usePendlePTYields";

export function MorphoPairName({ collateral, debt }: { collateral: string; debt: string }) {
  const fullName = `${collateral}/${debt}`;
  const assets = [parsePTToken(collateral), parsePTToken(debt)];
  const [collateralName, debtName] = assets.map(asset => asset.isPT ? asset.shortName : asset.originalSymbol);
  const maturities = assets.flatMap(asset =>
    asset.isPT && asset.formattedMaturity ? [asset.formattedMaturity] : [],
  );

  return (
    <h4 aria-label={fullName} title={fullName} className="min-w-0 text-base font-semibold leading-tight tracking-tight sm:text-lg">
      <span aria-hidden="true" className="block [overflow-wrap:anywhere]">
        {collateralName}<wbr />/{debtName}
      </span>
      {maturities.length > 0 && (
        <span aria-hidden="true" className="text-base-content/70 mt-0.5 block text-xs font-normal tracking-normal">
          {maturities.join(" / ")}
        </span>
      )}
    </h4>
  );
}
