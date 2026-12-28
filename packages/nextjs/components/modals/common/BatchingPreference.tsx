import { FC } from "react";
import { createCheckboxHandler } from "~~/utils/handlers";

interface BatchingPreferenceProps {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
  isLoaded: boolean;
}

/**
 * "Batch transactions with smart account" option above a dialog's main button
 * (docs/redesign/screens/deposit.html). The whole row is the tap target, 44px tall.
 */
export const BatchingPreference: FC<BatchingPreferenceProps> = ({ enabled, setEnabled, isLoaded }) => {
  if (!isLoaded) {
    return null;
  }

  return (
    <label className="text-k-text mb-2 flex min-h-11 cursor-pointer items-center gap-3">
      <input
        type="checkbox"
        checked={enabled}
        onChange={createCheckboxHandler(setEnabled)}
        className="checkbox checkbox-primary size-[22px] rounded-md"
      />
      <span>Batch transactions with smart account</span>
    </label>
  );
};
