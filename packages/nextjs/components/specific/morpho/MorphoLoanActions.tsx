import { type MouseEvent, useId, useRef } from "react";
import * as Popover from "@radix-ui/react-popover";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import type { SegmentedAction } from "~~/components/common/SegmentedActionBar";
import strip from "./MorphoLoanActionStrip.module.css";
import styles from "./MorphoLoanCard.module.css";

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

// The full Manage menu also offers asset swaps. These shortcuts sit under their respective balances.
const collateralShortcuts: Record<string, string> = {
  deposit: "Deposit",
  withdraw: "Withdraw",
  move: collateralLabels.move,
};
const debtShortcuts: Record<string, string> = {
  repay: debtLabels.repay,
  borrow: debtLabels.borrow,
  move: debtLabels.move,
  close: debtLabels.close,
};

function focusActionOpener(event: MouseEvent<HTMLButtonElement>) {
  // Establish the dialog's return target even when the browser doesn't focus pointer clicks.
  event.currentTarget.focus({ preventScroll: true });
}

export function MorphoLoanActionStrip({ collateralActions, debtActions }: Omit<Props, "pair">) {
  const groups = [
    { name: "Collateral actions", actions: collateralActions, labels: collateralShortcuts },
    { name: "Debt actions", actions: debtActions, labels: debtShortcuts },
  ].map(group => ({ ...group, actions: group.actions.filter(action => Object.hasOwn(group.labels, action.key)) }));

  if (groups.every(group => !group.actions.length)) return null;

  return (
    <div className={strip.row}>
      {groups.map(({ name, actions, labels }) => (
        <div key={name} role={actions.length ? "group" : undefined} aria-label={actions.length ? name : undefined} className={strip.leg}>
          {actions.map(action => (
            <button
              key={action.key}
              type="button"
              title={action.title}
              disabled={action.disabled}
              onClickCapture={focusActionOpener}
              onClick={action.onClick}
            >
              {action.icon && <span aria-hidden="true">{action.icon}</span>}
              {labels[action.key]}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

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
          className="text-base-content hover:bg-[#40444a] focus-visible:outline-primary inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-[#303338] px-3 text-sm font-medium focus-visible:outline focus-visible:outline-2"
        >
          <span>Manage<span className={styles.fullActionLabel}> loan</span></span> <ChevronDownIcon aria-hidden="true" className="size-3.5" />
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
          <h3 id={titleId} className="mb-2 text-base font-semibold [overflow-wrap:anywhere]">Manage {pair}</h3>
          <div className="divide-base-300 grid grid-cols-2 divide-x">
            {[
              { heading: "Collateral", actions: collateralActions, labels: collateralLabels },
              { heading: "Debt", actions: debtActions, labels: debtLabels },
            ].map(({ heading, actions, labels }) => (
              <div key={heading} role="group" aria-label={heading} className="min-w-0 first:pr-2 last:pl-2">
                <p aria-hidden="true" className="text-base-content/60 mb-1 px-1 text-xs font-medium">{heading}</p>
                {actions.map(action => (
                  <Popover.Close key={action.key} asChild>
                    <button
                      type="button"
                      disabled={action.disabled}
                      title={action.title}
                      onClick={() => choose(action)}
                      className="hover:bg-base-200 focus-visible:bg-base-200 focus-visible:outline-primary flex min-h-10 w-full items-center gap-1.5 rounded px-1 text-left text-sm focus-visible:outline focus-visible:outline-2 disabled:opacity-50"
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
