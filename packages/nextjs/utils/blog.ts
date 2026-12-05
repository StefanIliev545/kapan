import { cache } from "react";
import matter from "gray-matter";
import fs from "node:fs";
import path from "node:path";

const postsDirectory = path.join(process.cwd(), "data/blog");

export type CoverImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

export type BlogPost = {
  slug: string;
  title: string;
  excerpt: string;
  coverImage: string | CoverImage;
  date: string;
  updated?: string;
  readTime: string;
  category: string;
  featured?: boolean;
  content?: string;
};

// Human-readable front matter dates are calendar days. Interpret them in UTC even on regional build hosts.
export function publicationDate(date: string): string {
  const utc = /^\d{4}-\d{2}-\d{2}/.test(date) ? date : `${date} UTC`;
  return new Date(utc).toISOString().slice(0, 10);
}

export function getAllPostSlugs(): string[] {
  return fs
    .readdirSync(postsDirectory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith(".mdx"))
    .map(entry => entry.name.slice(0, -4));
}

const readPost = cache((slug: string) => {
  const { data, content } = matter(fs.readFileSync(path.join(postsDirectory, `${slug}.mdx`), "utf8"));
  const summary: BlogPost = { ...(data as Omit<BlogPost, "slug" | "content">), slug };
  return { summary, content };
});

export const getSortedPostsData = cache((): BlogPost[] =>
  getAllPostSlugs()
    .map(slug => readPost(slug).summary)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
);

export const getPostData = cache((slug: string): BlogPost | undefined => {
  if (!getAllPostSlugs().includes(slug)) return undefined;
  const { summary, content } = readPost(slug);
  return { ...summary, content };
});
