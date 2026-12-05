import type { ComponentPropsWithoutRef } from "react";
import Image from "next/image";
import { notFound } from "next/navigation";
import BlogPostContent from "./BlogPostContent";
import type { Metadata } from "next";
import { MDXRemote } from "next-mdx-remote/rsc";
import { JsonLd } from "~~/components/common/JsonLd";
import { getAllPostSlugs, getPostData, getSortedPostsData, publicationDate } from "~~/utils/blog";
import { SITE_URL, getMetadata } from "~~/utils/scaffold-eth/getMetadata";

// Static style for MDX images - extracted to avoid creating new object on each render
const mdxImageStyle = { height: "auto", width: "100%" };

// Types for MDX components
type HeadingProps = ComponentPropsWithoutRef<"h1">;
type ParagraphProps = ComponentPropsWithoutRef<"p">;
type ListProps = ComponentPropsWithoutRef<"ul">;
type ListItemProps = ComponentPropsWithoutRef<"li">;
type StrongProps = ComponentPropsWithoutRef<"strong">;
type AnchorProps = ComponentPropsWithoutRef<"a">;
interface MdxImageProps {
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
}

// Custom MDX components.
// Headings are demoted one level: the post title is the page's single <h1> (BlogPostContent),
// so body markdown `#`/`##`/`###` render as <h2>/<h3>/<h4> to keep one h1 per page (SEO/a11y)
// while preserving the visual sizes.
const mdxComponents = {
  h1: (props: HeadingProps) => <h2 className="mb-4 mt-8 text-3xl font-bold" {...props} />,
  h2: (props: HeadingProps) => <h3 className="mb-4 mt-8 text-2xl font-bold" {...props} />,
  h3: (props: HeadingProps) => <h4 className="mb-3 mt-6 text-xl font-bold" {...props} />,
  p: (props: ParagraphProps) => <p className="my-4" {...props} />,
  ul: (props: ListProps) => <ul className="my-4 ml-6 list-disc" {...props} />,
  ol: (props: ListProps) => <ol className="my-4 ml-6 list-decimal" {...props} />,
  li: (props: ListItemProps) => <li className="my-1" {...props} />,
  strong: (props: StrongProps) => <strong className="font-bold" {...props} />,
  a: (props: AnchorProps) => <a className="text-primary dark:text-accent hover:underline" {...props} />,
  img: (props: MdxImageProps) => (
    <Image
      src={props.src ?? ""}
      alt={props.alt ?? ""}
      width={props.width ?? 800}
      height={props.height ?? 450}
      sizes="(max-width: 768px) 100vw, 800px"
      style={mdxImageStyle}
    />
  ),
};

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllPostSlugs().map(slug => ({ slug }));
}

type BlogParams = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: BlogParams): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostData(slug);
  if (!post) notFound();
  const base = getMetadata({
    title: post.title,
    description: post.excerpt,
    imageRelativePath: typeof post.coverImage === "string" ? post.coverImage : post.coverImage.src,
    canonicalPath: `/blog/${slug}`,
  });
  return {
    ...base,
    openGraph: {
      ...base.openGraph,
      type: "article",
      publishedTime: publicationDate(post.date),
      modifiedTime: post.updated && publicationDate(post.updated),
    },
  };
}

export default async function BlogPostPage({ params }: BlogParams) {
  const { slug } = await params;
  const post = getPostData(slug);
  if (!post) notFound();
  const relatedPosts = getSortedPostsData()
    .filter(other => other.slug !== slug)
    .slice(0, 3);
  const { content, ...summary } = post;
  const image = typeof post.coverImage === "string" ? post.coverImage : post.coverImage.src;
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    datePublished: publicationDate(post.date),
    dateModified: post.updated && publicationDate(post.updated),
    description: post.excerpt,
    url: `${SITE_URL}/blog/${slug}`,
    image: new URL(image, SITE_URL).href,
  };

  return (
    <>
      <JsonLd value={articleSchema} />
      <BlogPostContent post={summary} relatedPosts={relatedPosts}>
        {content && <MDXRemote source={content} components={mdxComponents} />}
      </BlogPostContent>
    </>
  );
}
