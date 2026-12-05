import type { Meta, StoryObj } from "@storybook/react";
import { AppHeader } from "./AppHeader";

export default {
  title: "Navigation/Workspace header",
  component: AppHeader,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof AppHeader>;

export const Default: StoryObj<typeof AppHeader> = {};
