"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { WIDE_QUERY, useMediaQuery } from "~~/hooks/useMediaQuery";

export interface DialogShellProps {
  isOpen: boolean;
  onClose: () => void;
  /** "Repay USDC". Names the dialog for screen readers. */
  title: string;
  /** Token or protocol icon, 36px */
  icon?: ReactNode;
  /** Line under the title: protocol and network, e.g. "Aave V3 on Base" */
  subtitle?: ReactNode;
  /** 600px wide when centred, or 880px for Refinance */
  size?: "default" | "big";
  /** The main button and anything that must stay with it. Sticks to the bottom in a sheet or column. */
  footer?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The one shell every redesigned dialog sits in (docs/redesign/HANDOFF.md, "Layout" and
 * "Accessibility"; markup from docs/redesign/screens/repay.html). It replaces BaseModal.tsx and
 * SwapModalShell.tsx as each dialog is rebuilt.
 *
 * Three modes, by window width:
 *  - under 760px: a sheet from the bottom, 72px of the page still visible above it
 *  - 760 to 1599px: centred, 600px wide (880px with size="big")
 *  - 1600px and up: fills the right column, without dimming. The page stays usable and scrolls
 *    on its own, so the dialog is not modal there: no aria-modal, no focus trap.
 *
 * In every mode: role="dialog" labelled by its title, focus moves in on open and back on close,
 * Escape closes.
 *
 * Inside, `[container-type:inline-size]` lets headline and amount sizes follow the dialog's own
 * width (the `cqi` units in AmountBox and DialogHeadline).
 */
export const DialogShell = ({ isOpen, onClose, title, icon, subtitle, size = "default", footer, children }: DialogShellProps) => {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const isWide = useMediaQuery(WIDE_QUERY);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus in on open, back to where it was on close
  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    // The amount field if there is one, otherwise the dialog itself
    const first = panel?.querySelector<HTMLElement>("input:not([disabled])") ?? panel;
    first?.focus({ preventScroll: true });
    return () => previous?.focus?.({ preventScroll: true });
  }, [isOpen]);

  // Escape closes; below 1600px Tab stays inside
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || isWide) return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isWide]);

  // The page behind a sheet or a centred dialog doesn't scroll
  useEffect(() => {
    if (!isOpen || isWide) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen, isWide]);

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={
        // Sheet and centred: a dimmed layer that scrolls when the dialog is taller than the window.
        // The dialog is placed with auto margins, not justify/align, so its top stays reachable.
        "k-scroll fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[rgba(9,12,11,0.74)] pt-[72px] " +
        "tablet:px-6 tablet:py-8 " +
        // Wide: the right column, under the sticky header (85px tall), no dimming
        "wide:border-k-line-soft wide:bg-k-bg wide:left-auto wide:top-[85px] wide:z-20 wide:w-[calc(var(--k-side)+var(--k-gutter))] wide:border-l wide:p-0"
      }
      onMouseDown={event => {
        // A press on the dimmed area closes. In the right column there is no dimmed area.
        if (!isWide && event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal={isWide ? undefined : true}
        aria-labelledby={titleId}
        tabIndex={-1}
        className={
          "bg-k-card text-k-text tablet:mx-auto tablet:my-auto wide:m-0 mt-auto w-full rounded-t-[28px] px-[18px] pb-7 pt-4 outline-none " +
          "tablet:rounded-k-dialog tablet:px-8 tablet:pb-[30px] tablet:pt-[26px] tablet:shadow-[0_0_0_1px_var(--k-segment),0_40px_140px_#000] " +
          (size === "big" ? "tablet:max-w-[880px] " : "tablet:max-w-[600px] ") +
          "wide:max-w-none wide:rounded-none wide:bg-transparent wide:pb-8 wide:pl-8 wide:pr-[var(--k-gutter)] wide:shadow-none"
        }
      >
        <div className="flex flex-col gap-5 [container-type:inline-size]">
          <div className="flex items-center gap-3">
            {icon}
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="font-display text-k-text m-0 truncate text-[22px] font-medium leading-[1.2]">
                {title}
              </h2>
              {subtitle && <div className="text-k-muted flex items-center gap-1.5 text-sm">{subtitle}</div>}
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="bg-k-raised hover:bg-k-segment grid size-11 flex-none place-items-center rounded-full transition-colors duration-150"
            >
              <XMarkIcon aria-hidden="true" className="size-[22px]" />
            </button>
          </div>

          {children}

          {footer && (
            // Sticks to the bottom of a sheet and of the right column; static when centred
            <div className="bg-k-card tablet:static tablet:m-0 tablet:p-0 tablet:shadow-none wide:bg-k-bg wide:sticky wide:-mx-1 wide:-mb-8 wide:px-1 wide:pb-[26px] wide:pt-2 wide:shadow-[0_-16px_18px_var(--k-bg)] sticky bottom-0 -mx-1 -mb-7 px-1 pb-6 pt-2 shadow-[0_-14px_16px_var(--k-card)]">
              {footer}
            </div>
          )}
        </div>
      </section>
    </div>,
    document.body,
  );
};

/** The outcome a dialog leads with, in dollars or health: "Save $276.74 a year" (HANDOFF.md, rule 5) */
export const DialogHeadline = ({
  children,
  tone = "plain",
  detail,
}: {
  children: ReactNode;
  /** better: gold. risk: closer to liquidation. muted: the amount can't be used. */
  tone?: "plain" | "better" | "risk" | "muted";
  /** Line under it, e.g. "4.95% APR. You owe 27,400.00 USDC" */
  detail?: ReactNode;
}) => {
  const colour = { plain: "text-k-text", better: "text-k-accent", risk: "text-k-risk", muted: "text-k-muted" }[tone];
  return (
    <div>
      <p className={`font-display m-0 text-[clamp(27px,8.4cqi,40px)] font-medium leading-[1.1] tracking-[-0.02em] ${colour}`}>
        {children}
      </p>
      {detail && <p className="text-k-muted m-0 mt-1.5">{detail}</p>}
    </div>
  );
};

/** Main button of a dialog: 60px, gold, always says what will happen or why it can't */
export const DialogMainButton = ({
  children,
  onClick,
  disabled,
  busy,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-busy={busy || undefined}
    className="bg-k-accent text-k-on-accent disabled:bg-k-raised disabled:text-k-muted h-[60px] w-full rounded-[30px] px-6 text-lg font-semibold transition-[filter,background-color] duration-150 hover:brightness-105 disabled:cursor-not-allowed disabled:hover:brightness-100"
  >
    {children}
  </button>
);
