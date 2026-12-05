import type { MetadataRoute } from "next";
import { SITE_URL } from "~~/utils/scaffold-eth/getMetadata";

export default function robots(): MetadataRoute.Robots {
  return {
    // Let crawlers see the noindex directive on wallet and order pages.
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
