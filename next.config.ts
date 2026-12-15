import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // keep the CommonJS web-push package out of the bundle, load it with Node's require
  serverExternalPackages: ["web-push"],
};

export default nextConfig;
