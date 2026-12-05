import { useId, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import type { SegmentedAction } from "~~/components/common/SegmentedActionBar";

const collateralLabels: Record<string, string> = {
  deposit: "Add collateral",
  withdraw: "Withdraw collateral",
  swap: "Swap collateral",
  move: "Move collateral",
};

const debtLabels: Record<string, string> = {
  borrow: "Borrow more",
  repay: "Repay debt",
  swap: "Swap debt",
  move: "Refinance debt",
  close: "Repay with collateral",
};

type Props = {
  pair: string;
  collateralActions: SegmentedAction[];
  debtActions: SegmentedAction[];
};

export function MorphoLoanActions({ pair, collateralActions, debtActions }: Props) {
  const titleId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const openingAction = useRef(false);

  function choose(action: SegmentedAction) {
    // Restore the starting point before the action's dialog takes focus.
    openingAction.current = true;
    trigger.current?.focus();
    action.onClick();
  }

  return (
    <Popover.Root onOpenChange={open => {
      if (open) openingAction.current = false;
    }}>
      <Popover.Trigger asChild>
        <button
          ref={trigger}
          type="button"
          aria-label={`Manage ${pair} loan`}
          className="border-base-content/20 bg-base-100 hover:border-primary/60 focus-visible:outline-primary ml-auto inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 sm:ml-1"
        >
          Manage <ChevronDownIcon aria-hidden="true" className="size-3.5" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          collisionPadding={12}
          aria-labelledby={titleId}
          className="border-base-300 bg-base-100 text-base-content z-50 max-h-[var(--radix-popover-content-available-height)] w-[min(22rem,var(--radix-popover-content-available-width))] overflow-auto rounded-lg border p-3 shadow-xl"
          onCloseAutoFocus={event => {
            if (openingAction.current) event.preventDefault();
          }}
        >
          <h3 id={titleId} className="mb-2 truncate text-sm font-semibold">Manage {pair}</h3>
          <div className="divide-base-300 grid grid-cols-2 divide-x">
            {[
              { heading: "Collateral", actions: collateralActions, labels: collateralLabels },
              { heading: "Debt", actions: debtActions, labels: debtLabels },
            ].map(({ heading, actions, labels }) => (
              <div key={heading} role="group" aria-label={heading} className="min-w-0 first:pr-2 last:pl-2">
                <p aria-hidden="true" className="text-base-content/60 mb-1 px-1 text-[11px] font-medium">{heading}</p>
                {actions.map(action => (
                  <Popover.Close key={action.key} asChild>
                    <button
                      type="button"
                      disabled={action.disabled}
                      title={action.title}
                      onClick={() => choose(action)}
                      className="hover:bg-base-200 focus-visible:bg-base-200 focus-visible:outline-primary flex min-h-9 w-full items-center gap-1.5 rounded px-1 text-left text-xs focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
                    >
                      <span aria-hidden="true" className="text-base-content/60 shrink-0">{action.icon}</span>
                      {labels[action.key] ?? action.label}
                    </button>
                  </Popover.Close>
                ))}
              </div>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
