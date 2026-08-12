export const BRAND = {
  name: "VibePatch AI",
  domain: "vibepatch.ai",
  tagline: "Find leaked API keys. Fix them with one PR.",
  price: 24,
} as const;

export const SCAN_OPTIONS = [
  {
    id: "security" as const,
    title: "Security Scan",
    description:
      "Detect exposed API keys in client bundles — OpenAI, Stripe, Supabase, and more.",
    icon: "Shield",
    duration: "~30s",
  },
  {
    id: "aeo" as const,
    title: "AEO Audit",
    description:
      "Answer Engine Optimization — llms.txt, structured data, and AI crawler readiness.",
    icon: "Bot",
    duration: "~45s",
  },
  {
    id: "seo" as const,
    title: "SEO Audit",
    description:
      "Meta tags, headers, sitemap signals, and search engine visibility checks.",
    icon: "Search",
    duration: "~45s",
  },
  {
    id: "full" as const,
    title: "Full All-in-One Audit",
    description:
      "Complete security + AEO + SEO sweep with prioritized fix recommendations.",
    icon: "Zap",
    duration: "~90s",
    recommended: true,
  },
];

export const MCP_CONFIG = {
  mcpServers: {
    vibepatch: {
      command: "npx",
      args: ["-y", "@vibepatch/mcp-server"],
      env: {
        VIBEPATCH_API_KEY: "vp_live_your_key_here",
      },
    },
  },
};
