import type { NextConfig } from "next";

// Today's site and API (FastAPI). Locally: uvicorn on port 8000.
const legacy = process.env.LEGACY_ORIGIN ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async rewrites() {
    return {
      // checked only after every page and file in this app: anything not moved yet goes to the current site
      fallback: [{ source: "/:path*", destination: `${legacy}/:path*` }],
    };
  },
};

export default nextConfig;
