import { FC } from "react";
import { PlusIcon } from "@heroicons/react/24/outline";

/**
 * Secondary "add" action under a position card: "Add supply", "Add loop", "Borrow"
 * (docs/redesign/screens/positions.html). A quiet pill, 44px tall.
 *
 * `variant` is kept for the callers but no longer changes the colour: gold is reserved for the
 * one main action and for "better for the user".
 */
export const AddButton: FC<{
  onClick: () => void;
  label: string;
  disabled?: boolean;
  title?: string;
  variant?: "primary" | "secondary";
}> = ({ onClick, label, disabled, title }) => (
  <button
    className="bg-k-raised text-k-text hover:bg-k-segment inline-flex h-11 items-center justify-center gap-2 rounded-[22px] px-4 transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50"
    onClick={onClick}
    disabled={disabled}
    title={title}
    type="button"
  >
    <PlusIcon aria-hidden="true" className="size-4 flex-none" />
    {label}
  </button>
);
