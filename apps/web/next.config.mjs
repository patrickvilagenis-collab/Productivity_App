/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lint is run separately; don't block production builds on it.
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    // Route handlers that call external APIs (Claude/OpenAI/Telegram).
    serverComponentsExternalPackages: ["@anthropic-ai/sdk", "openai"],
  },
};

export default nextConfig;
