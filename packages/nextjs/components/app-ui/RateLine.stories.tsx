import type { Meta, StoryObj } from "@storybook/react";
import { RateLine } from "./RateLine";

// The redesign's tokens only exist under `.kapan-app` (styles/kapan-app.css)
const withAppTheme = (Story: () => React.ReactElement) => (
  <div data-theme="kapan-app" className="kapan-app bg-k-card rounded-k-card p-10">
    <Story />
  </div>
);

const meta: Meta<typeof RateLine> = {
  title: "App UI/RateLine",
  component: RateLine,
  decorators: [withAppTheme],
  parameters: { layout: "padded" },
};
export default meta;

type Story = StoryObj<typeof RateLine>;

const venus = { id: "venus", name: "Venus", rate: 3.94, icon: "/logos/venus.svg" };
const aave = { id: "aave", name: "Aave", rate: 4.62, icon: "/logos/aave.svg" };
const morpho = { id: "morpho", name: "You, on Morpho", rate: 4.95, icon: "/logos/morpho.svg" };
const compound = { id: "compound", name: "Compound", rate: 4.66, icon: "/logos/compound.svg" };

/** A cheaper loan exists: the gold stretch is the saving */
export const CheaperLoanExists: Story = { args: { points: [morpho, venus, aave], youId: "morpho", bestId: "venus" } };

/** Two rates almost touch: labels go to opposite sides and the circles step off the line */
export const TwoRatesTouch: Story = { args: { points: [morpho, venus, aave, compound], youId: "morpho", bestId: "venus" } };

/** Already cheapest: no stretch, nothing gold */
export const AlreadyBest: Story = {
  args: { points: [{ ...venus, name: "You, on Venus" }, aave, { ...morpho, name: "Morpho" }], youId: "venus", bestId: "venus" },
};

/** Phones and narrow columns: cheapest at the top */
export const Vertical: Story = {
  args: { points: [morpho, { ...venus, caption: "Cheapest on Base" }, aave], youId: "morpho", bestId: "venus", orientation: "down" },
};

/** One market only: a single point, centred */
export const SingleMarket: Story = { args: { points: [venus], bestId: "venus" } };
