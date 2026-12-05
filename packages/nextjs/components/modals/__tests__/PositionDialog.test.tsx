import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { PositionDialog } from "../common/PositionDialog";

it("returns focus to Manage after the preview closes and releases the top layer for wallet approvals", () => {
  const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
  function Loan() {
    const [open, setOpen] = useState(false);
    const [awaitingWallet, setAwaitingWallet] = useState(false);
    return <>
      <button onClick={() => setOpen(true)}>Manage</button>
      {open && <PositionDialog label="Repay" awaitingWallet={awaitingWallet} onClose={() => setOpen(false)}>
        <button onClick={() => setAwaitingWallet(true)}>Request approval</button>
        <button onClick={() => setOpen(false)}>Close</button>
      </PositionDialog>}
    </>;
  }
  try {
    render(<Loan />);
    const manage = screen.getByRole("button", { name: "Manage" });
    manage.focus();
    fireEvent.click(manage);
    expect(showModal).toHaveBeenCalledTimes(1);
    const approve = screen.getByRole("button", { name: "Request approval" });
    approve.focus();
    fireEvent.click(approve);
    expect(screen.getByRole("dialog", { name: "Repay" })).toHaveAttribute("open");
    expect(showModal).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(manage).toHaveFocus();
  } finally {
    showModal.mockRestore();
  }
});
