import type { NextConfig } from 'next';

/** Identifies this deploy, so open tabs can tell a newer one has gone out (see `UpdateOverlay`). */
const BUILD_ID = process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? `local-${Date.now()}`;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  devIndicators: false,
};

export default nextConfig;
