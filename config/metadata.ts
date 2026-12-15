import type { Metadata } from "next";

import { siteConfig } from "@/config/site";

/**
 * Global metadata, driven by `config/site.ts`. Page-level `metadata` exports
 * plug their title into the `%s` template automatically. Kept out of
 * `app/layout.tsx` so tests can import it without loading `next/font`.
 *
 * No `alternates.canonical` here: it would be inherited by every page
 * (login included) and point them all at the home page. Same for `openGraph.url`
 * (treated as canonical by Facebook/LinkedIn): left unset so crawlers use the fetched URL.
 */
export const rootMetadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
  },
  twitter: {
    card: "summary",
    title: siteConfig.name,
    description: siteConfig.description,
  },
};
