import AboutPageContent from "./AboutPageContent";
import type { Metadata } from "next";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata: Metadata = getMetadata({
  title: "About Kapan Finance",
  description:
    "Meet the people and purpose behind Kapan, an interface for exploring lending markets and managing on-chain positions.",
  canonicalPath: "/about",
});

export default function AboutPage() {
  return <AboutPageContent />;
}
