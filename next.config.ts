import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
    serverActions: {
      bodySizeLimit: "3mb",
    },
  },
  agentRules: false,
};

export default nextConfig;
