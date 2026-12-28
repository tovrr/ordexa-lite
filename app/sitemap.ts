import type { MetadataRoute } from "next";

import { readBasePath } from "@/config/base-path";
import { siteConfig } from "@/config/site";

// Needed for the STATIC_EXPORT build (`output: "export"`).
export const dynamic = "force-static";

/**
 * Public pages of the demo. Keep in sync with the routes under `app/`;
 * `tests/links.test.mjs` fails when the sitemap and the routes differ.
 */
const sitemapPaths = ["/", "/login"];

export default function sitemap(): MetadataRoute.Sitemap {
  // The static export (next.config.ts) sets `trailingSlash: true`: the pages
  // are served at /login/, so list that final URL, not a redirecting one.
  const trailingSlash = process.env.STATIC_EXPORT === "1";
  const basePath = readBasePath();
  return sitemapPaths.map((p) => {
    const path = trailingSlash && !p.endsWith("/") ? `${p}/` : p;
    return { url: new URL(basePath + path, siteConfig.url).href };
  });
}
