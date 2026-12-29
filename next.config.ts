import type { NextConfig } from "next";

import { readBasePath } from "@/config/base-path";

/**
 * `STATIC_EXPORT=1 npm run build` emits a fully static site into `out/`
 * (see README, "Static demo export"). The default build is unchanged.
 * `BASE_PATH=/<repo>` additionally serves that export under a path.
 */
const staticExport = process.env.STATIC_EXPORT === "1";
const basePath = readBasePath();

const nextConfig: NextConfig = {
  ...(staticExport && {
    output: "export",
    trailingSlash: true,
    images: { unoptimized: true },
    ...(basePath && { basePath }),
  }),
};

export default nextConfig;
