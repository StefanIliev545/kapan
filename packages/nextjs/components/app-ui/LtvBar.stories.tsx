import type { Meta, StoryObj } from "@storybook/react";
import { LtvBar } from "./LtvBar";

// The redesign's tokens only exist under `.kapan-app` (styles/kapan-app.css)
const withAppTheme = (Story: () => React.ReactElement) => (
  <div data-theme="kapan-app" className="kapan-app bg-k-card rounded-k-card w-[520px] p-8">
    <Story />
  </div>
);

const meta: Meta<typeof LtvBar> = {
  title: "App UI/LtvBar",
  component: LtvBar,
  decorators: [withAppTheme],
  parameters: { layout: "centered" },
};
export default meta;

type Story = StoryObj<typeof LtvBar>;

/** LTV 46.4%, liquidation at 86%, auto-deleverage steps in at 75% */
export const Healthy: Story = { args: { ltv: 46.4, liquidationLtv: 86, markerLtv: 75, markerLabel: "Auto-deleverage" } };

/** Repaying: the gold part is what the action removes */
export const GetsSafer: Story = { args: { ltv: 46.4, nextLtv: 31, liquidationLtv: 86 } };

/** Borrowing more, still safe: the grey part is what the action adds */
export const AddsRisk: Story = { args: { ltv: 31.3, nextLtv: 52, liquidationLtv: 78.9, markerLtv: 73, markerLabel: "Borrow limit" } };

/** Health factor under 1.25 after the action: risk colour */
export const Tight: Story = { args: { ltv: 46.4, nextLtv: 74, liquidationLtv: 86 } };

/** Already close to liquidation */
export const TightToday: Story = { args: { ltv: 80, liquidationLtv: 86 } };
