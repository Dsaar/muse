import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  // There's no home page yet. Runs before the proxy, so signed out visitors then go to sign in.
  async redirects() {
    return [{ source: "/", destination: "/studio", permanent: false }];
  },
  partialPrefetching: true,
  // Teammates' photos on their prompts come from Clerk (plan 09).
  images: { remotePatterns: [{ protocol: "https", hostname: "img.clerk.com" }] },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
