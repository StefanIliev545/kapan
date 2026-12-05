"use client";

import { type ChangeEvent, useCallback, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { BlogPost } from "~~/utils/blog";

export default function BlogContent({ posts }: { posts: BlogPost[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const categories = useMemo(() => [...new Set(posts.map(post => post.category))], [posts]);
  const changeQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => setQuery(event.currentTarget.value), []);
  const changeCategory = useCallback((event: ChangeEvent<HTMLSelectElement>) => setCategory(event.currentTarget.value), []);
  const search = query.trim().toLowerCase();
  const results = posts.filter(
    post => (!category || post.category === category) && `${post.title} ${post.excerpt}`.toLowerCase().includes(search),
  );

  return (
    <section className="mx-auto w-full max-w-5xl px-6 py-12 sm:py-16">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">DeFi lending articles</h1>
      <p className="text-base-content/80 mt-4 max-w-xl leading-relaxed">
        Explore lending markets, borrowing costs and the mechanics of managing a position.
      </p>
      <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm font-medium">
          Search articles
          <input
            type="search"
            className="input input-bordered"
            value={query}
            onChange={changeQuery}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Topic
          <select
            className="select select-bordered"
            value={category}
            onChange={changeCategory}
          >
            <option value="">All topics</option>
            {categories.map(value => (
              <option key={value}>{value}</option>
            ))}
          </select>
        </label>
      </div>
      {results.length === 0 && (
        <p role="status" className="mt-8">
          No articles match this search. Try another term or select all topics.
        </p>
      )}
      <ul className="mt-9 grid gap-x-8 gap-y-10 sm:grid-cols-2">
        {results.map(post => {
          const image = typeof post.coverImage === "string" ? post.coverImage : post.coverImage.src;
          return (
            <li key={post.slug}>
              <Link href={`/blog/${post.slug}`} className="group block">
                <div className="relative aspect-[2/1] overflow-hidden rounded-lg">
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 46vw, 460px"
                    className="object-cover"
                  />
                </div>
                <p className="text-base-content/70 mt-4 text-sm">
                  {post.featured ? "Featured · " : ""}
                  {post.category} · {post.date}
                </p>
                <h2 className="group-hover:text-primary mt-2 text-xl font-semibold tracking-tight">{post.title}</h2>
                <p className="text-base-content/80 mt-2 leading-relaxed">{post.excerpt}</p>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
