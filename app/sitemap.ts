import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";

// Needed for the STATIC_EXPORT build (`output: "export"`).
export const dynamic = "force-static";

/**
 * Public pages of the demo. Keep in sync with the routes under `app/`;
 * `tests/links.test.mjs` fails when the sitemap and the routes differ.
 */
const sitemapPaths = ["/", "/login"];

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapPaths.map((p) => ({ url: new URL(p, siteConfig.url).href }));
}
