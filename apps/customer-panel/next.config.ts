import path from "node:path";
import type { NextConfig } from "next";
import { panelProductImagePatterns } from "./lib/panel-product-images";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  transpilePackages: ["@celebix/saas-contracts"],
  turbopack: {
    root: path.join(import.meta.dirname, "../.."),
  },
  poweredByHeader: false,
  images: {
    remotePatterns: panelProductImagePatterns,
    imageSizes: [48, 96],
    formats: ["image/webp"],
    maximumRedirects: 0,
    maximumResponseBody: 6 * 1024 * 1024,
    minimumCacheTTL: 14_400,
  },
};

export default nextConfig;
