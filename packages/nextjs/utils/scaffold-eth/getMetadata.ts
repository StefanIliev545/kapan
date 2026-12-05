import type { Metadata } from "next";

// The apex domain owns public content on every deployment, including previews.
export const SITE_URL = "https://kapan.finance";

export function getMetadata({
  title,
  description,
  canonicalPath,
  imageRelativePath = "/thumbnail.png",
}: {
  title: string;
  description: string;
  canonicalPath?: string;
  imageRelativePath?: string;
}): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    applicationName: "Kapan Finance",
    alternates: canonicalPath ? { canonical: canonicalPath } : undefined,
    openGraph: {
      title,
      description,
      siteName: "Kapan Finance",
      type: "website",
      locale: "en_US",
      url: canonicalPath,
      images: [imageRelativePath],
    },
    twitter: {
      card: "summary_large_image",
      site: "@KapanFinance",
      title,
      description,
      images: [imageRelativePath],
    },
    icons: {
      icon: [{ url: "/favicon.png", sizes: "32x32", type: "image/png" }],
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}
