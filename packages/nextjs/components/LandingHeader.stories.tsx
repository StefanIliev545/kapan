import type { Meta, StoryObj } from "@storybook/react";
import { LandingHeader } from "./LandingHeader";

const meta = {
  title: "Navigation/LandingHeader",
  component: LandingHeader,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof LandingHeader>;

export default meta;
export const Default: StoryObj<typeof meta> = {};
