
import type { Metadata } from "next";

export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

// JSON.stringify leaves "<" alone, so a title containing </script> would close the tag.
// Escape it.
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function pageMetadata({
  title,
  description,
  path,
  image,
  noIndex = false,
  absolute = false,
  type = "website",
}: {
  title: string;
  description: string;
  path: string;
  image?: string | null;
  noIndex?: boolean;
  absolute?: boolean;
  type?: "website" | "article";
}): Metadata {

  const url = `${siteUrl}${path}`;
  const images = image
    ? [{ url: image, width: 1200, height: 630, alt: title }]
    : undefined;

  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: {
      canonical: url,
      types: {
        "application/rss+xml": [
          { url: `${siteUrl}/feed.xml`, title: "Lumina RSS Feed" },
        ],
      },
    },
    robots: noIndex
      ? { index: false, follow: false }
      : { index: true, follow: true },
    openGraph: {
      title,
      description,
      url,
      type,
      siteName: "Lumina",
      ...(images ? { images } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

