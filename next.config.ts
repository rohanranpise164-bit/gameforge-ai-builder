import type { NextConfig } from "next";

const isGitHubPagesBuild = process.env.GITHUB_PAGES === "true";

const nextConfig: NextConfig = {
  ...(isGitHubPagesBuild
    ? { output: "export" as const, basePath: "/gameforge-ai-builder" }
    : {}),
  poweredByHeader: false,
};

export default nextConfig;
