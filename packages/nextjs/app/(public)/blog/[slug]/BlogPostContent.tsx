import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { type BlogPost, publicationDate } from "~~/utils/blog";
import { SITE_URL } from "~~/utils/scaffold-eth/getMetadata";

export default function BlogPostContent({
  post,
  relatedPosts,
  children,
}: {
  post: BlogPost;
  relatedPosts: BlogPost[];
  children: ReactNode;
}) {
  const image = typeof post.coverImage === "string" ? post.coverImage : post.coverImage.src;
  const shareUrl = `mailto:?subject=${encodeURIComponent(post.title)}&body=${encodeURIComponent(`${SITE_URL}/blog/${post.slug}`)}`;
  return (
    <article className="mx-auto w-full max-w-3xl px-6 py-12">
      <Link href="/blog" className="text-primary underline underline-offset-4">
        All articles
      </Link>
      <p className="text-base-content/70 mt-7 text-sm">
        {post.category} · <time dateTime={publicationDate(post.date)}>{post.date}</time>
        {post.updated && (
          <>
            {" "}
            · Updated <time dateTime={publicationDate(post.updated)}>{post.updated}</time>
          </>
        )}{" "}
        · {post.readTime}
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">{post.title}</h1>
      <p className="text-base-content/80 mt-5 text-lg leading-relaxed">{post.excerpt}</p>
      <div className="relative my-8 aspect-[2/1] overflow-hidden rounded-lg">
        <Image
          src={image}
          alt={typeof post.coverImage === "string" ? "" : post.coverImage.alt}
          fill
          sizes="(max-width: 768px) 100vw, 720px"
          className="object-cover"
        />
      </div>
      <div className="prose dark:prose-invert max-w-none">{children}</div>
      <a className="text-primary mt-6 inline-block underline underline-offset-4" href={shareUrl}>
        Share this article by email
      </a>
      {relatedPosts.length > 0 && (
        <aside className="border-base-content/15 mt-10 border-t pt-6">
          <h2 className="text-xl font-semibold">More articles</h2>
          <ul className="mt-4 space-y-3">
            {relatedPosts.map(other => (
              <li key={other.slug}>
                <Link className="text-primary underline underline-offset-4" href={`/blog/${other.slug}`}>
                  {other.title}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </article>
  );
}
