import type { MetadataRoute } from "next";
import { getSortedPostsData, publicationDate } from "~~/utils/blog";
import { RATES_CHAINS } from "~~/utils/rates";
import { SITE_URL } from "~~/utils/scaffold-eth/getMetadata";

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ["/", "/markets", "/rates", "/info", "/about", "/contracts", "/blog", "/license", "/privacy"];

  // Hubs link to tokens observed on that chain. A fixed token × chain list includes unavailable markets.
  return [
    ...paths.map(path => ({ url: `${SITE_URL}${path}` })),
    ...RATES_CHAINS.map(chain => ({ url: `${SITE_URL}/rates/${chain.slug}` })),
    ...getSortedPostsData().map(post => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      lastModified: publicationDate(post.updated ?? post.date),
    })),
  ];
}
