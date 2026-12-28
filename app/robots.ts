import type { MetadataRoute } from "next";

import { readBasePath } from "@/config/base-path";
import { siteConfig } from "@/config/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL(`${readBasePath()}/sitemap.xml`, siteConfig.url).href,
  };
}
