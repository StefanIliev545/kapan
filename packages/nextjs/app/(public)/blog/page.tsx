import BlogContent from "./BlogContent";
import type { Metadata } from "next";
import { getSortedPostsData } from "~~/utils/blog";
import { getMetadata } from "~~/utils/scaffold-eth/getMetadata";

export const metadata: Metadata = getMetadata({
  title: "DeFi Lending Articles | Kapan Finance",
  description: "Read about lending markets, borrowing costs and how to manage a DeFi position.",
  canonicalPath: "/blog",
});

export default function BlogPage() {
  return <BlogContent posts={getSortedPostsData()} />;
}
