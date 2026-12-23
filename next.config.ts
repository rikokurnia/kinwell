import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  typedRoutes: false,
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
  serverExternalPackages: ["@neondatabase/serverless"],
};

export default nextConfig;
