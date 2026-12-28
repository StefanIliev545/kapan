import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react";
import { AmountBox } from "./AmountBox";
import { DialogHeadline, DialogMainButton } from "./DialogShell";

// The redesign's tokens only exist under `.kapan-app` (styles/kapan-app.css). The inner wrapper is a
// container, as DialogShell is, so the amount and headline sizes follow its width.
const withDialogSurface = (Story: () => React.ReactElement) => (
  <div data-theme="kapan-app" className="kapan-app bg-k-card rounded-k-dialog w-[600px] max-w-full px-8 py-7">
    <div className="flex flex-col gap-5 [container-type:inline-size]">
      <Story />
    </div>
  </div>
);

const meta: Meta<typeof AmountBox> = {
  title: "App UI/AmountBox",
  component: AmountBox,
  decorators: [withDialogSurface],
  parameters: { layout: "centered" },
};
export default meta;

type Story = StoryObj<typeof AmountBox>;

const Example = ({ start, price }: { start: string; price: number | null }) => {
  const [value, setValue] = useState(start);
  const amount = Number.parseFloat(value || "0") || 0;
  return (
    <>
      <DialogHeadline tone="better" detail="4.95% APR. You owe 27,400.00 USDC">
        Save ${(amount * 0.0495).toFixed(2)} a year
      </DialogHeadline>
      <AmountBox
        value={value}
        onChange={setValue}
        tokenSymbol="USDC"
        tokenIcon="/logos/usdc.svg"
        balanceLabel="In your wallet: 3,240.55"
        usdValue={price === null ? null : `$${(amount * price).toFixed(2)}`}
        onPercent={percent => setValue(((3240.55 * percent) / 100).toFixed(2))}
      />
      <DialogMainButton onClick={() => undefined} disabled={amount === 0}>
        {amount === 0 ? "Enter an amount" : `Repay ${amount.toFixed(2)} USDC`}
      </DialogMainButton>
    </>
  );
};

/** Typing an amount: the headline and the button follow it */
export const WithAmount: Story = { render: () => <Example start="3000.00" price={1} /> };

/** Nothing typed yet: the button says what is missing */
export const Empty: Story = { render: () => <Example start="" price={1} /> };

/** Price unknown: the dollar value is a dash, never a guess */
export const UnknownPrice: Story = { render: () => <Example start="3000.00" price={null} /> };
