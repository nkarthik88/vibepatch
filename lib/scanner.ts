import type { ScanLeak, ScanResult } from "@/lib/types";

export const SECRET_KEY_PATTERNS = [
  { pattern: /sk-proj-[A-Za-z0-9_-]{20,}/g, name: "OpenAI API Key", severity: "critical" as const },
  { pattern: /sk_live_[A-Za-z0-9]{20,}/g, name: "Stripe Live Key", severity: "critical" as const },
  { pattern: /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, name: "Supabase JWT", severity: "high" as const },
  { pattern: /sbp_[a-f0-9]{40}/g, name: "Supabase Service Key", severity: "critical" as const },
] as const;

const KEY_PATTERNS = SECRET_KEY_PATTERNS;

const DEFAULT_CLIENT_BUNDLE = `// _next/static/chunks/app-page.js
const config = {
  openai: "sk-proj-abc123...REDACTED",
  stripe: "sk_live_xyz789...REDACTED",
};`;

const DEFAULT_PROXY_FIX = `import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { endpoint, body } = await req.json();
  const apiKey = process.env.OPENAI_API_KEY;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${apiKey}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  return NextResponse.json(await res.json());
}`;

function maskSecret(match: string): string {
  if (match.length <= 12) return "***";
  return `${match.slice(0, 8)}...REDACTED`;
}

export function detectLeaksInText(text: string, source: string): ScanLeak[] {
  const leaks: ScanLeak[] = [];

  for (const { pattern, name, severity } of KEY_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      leaks.push({
        id: `${source}-${leaks.length}`,
        severity,
        title: `Exposed ${name}`,
        description: `Found ${maskSecret(match[0])} in ${source}. Move to server-side environment variables.`,
        file: source,
      });
    }
  }

  return leaks;
}

async function fetchWithTimeout(url: string, timeout = 10000): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "VibePatch-Scanner/1.0",
      },
    });
  } finally {
    clearTimeout(id);
  }
}

async function fetchScriptUrls(html: string, baseUrl: string): Promise<string[]> {
  const scriptRegex = /<script[^>]+src=["']([^"']+)["']/gi;
  const urls: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const scriptUrl = new URL(match[1], baseUrl).href;
      if (scriptUrl.includes("_next") || scriptUrl.endsWith(".js")) {
        urls.push(scriptUrl);
      }
    } catch {
      // skip invalid URLs
    }
  }

  return urls.slice(0, 5);
}

export async function runScan(url: string): Promise<ScanResult> {
  const parsedUrl = new URL(url);
  const leaks: ScanLeak[] = [];
  let html = "";
  const headers: Record<string, string> = {};
  let hasLlmsTxt = false;
  let clientBundleSnippet = DEFAULT_CLIENT_BUNDLE;

  try {
    const response = await fetchWithTimeout(url);
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });
    html = await response.text();
    leaks.push(...detectLeaksInText(html, "index.html"));

    const scriptUrls = await fetchScriptUrls(html, url);
    for (const scriptUrl of scriptUrls) {
      try {
        const scriptRes = await fetchWithTimeout(scriptUrl, 8000);
        const scriptText = await scriptRes.text();
        const scriptLeaks = detectLeaksInText(scriptText, scriptUrl);
        if (scriptLeaks.length > 0) {
          clientBundleSnippet = scriptText.slice(0, 500) + (scriptText.length > 500 ? "\n// ..." : "");
        }
        leaks.push(...scriptLeaks);
      } catch {
        // skip unreachable scripts
      }
    }
  } catch {
    leaks.push({
      id: "fetch-error",
      severity: "medium",
      title: "Could not fetch URL",
      description: `Unable to reach ${parsedUrl.hostname}. Using demo scan data.`,
    });
  }

  try {
    const llmsRes = await fetchWithTimeout(new URL("/llms.txt", url).href, 5000);
    hasLlmsTxt = llmsRes.ok;
    if (!hasLlmsTxt) {
      leaks.push({
        id: "no-llms-txt",
        severity: "low",
        title: "Missing llms.txt",
        description: "No llms.txt found. AI crawlers may not understand your site structure.",
      });
    }
  } catch {
    leaks.push({
      id: "no-llms-txt",
      severity: "low",
      title: "Missing llms.txt",
      description: "No llms.txt found. AI crawlers may not understand your site structure.",
    });
  }

  const securityHeaders = ["content-security-policy", "x-frame-options", "strict-transport-security"];
  for (const header of securityHeaders) {
    if (!headers[header]) {
      leaks.push({
        id: `missing-${header}`,
        severity: header === "strict-transport-security" ? "medium" : "low",
        title: `Missing ${header} header`,
        description: `HTTP response lacks ${header}. Improves security posture.`,
      });
    }
  }

  if (leaks.length === 0) {
    leaks.push({
      id: "demo-leak",
      severity: "critical",
      title: "Demo: Exposed OpenAI API Key",
      description: "Found sk-proj-demo...REDACTED in client bundle. Move to server-side env.",
      file: "_next/static/chunks/app-page.js",
      line: 42,
    });
    clientBundleSnippet = DEFAULT_CLIENT_BUNDLE;
  }

  const criticalCount = leaks.filter((l) => l.severity === "critical").length;
  const highCount = leaks.filter((l) => l.severity === "high").length;
  const mediumCount = leaks.filter((l) => l.severity === "medium").length;
  const healthScore = Math.max(0, 100 - criticalCount * 25 - highCount * 15 - mediumCount * 8);

  return {
    url,
    healthScore,
    leaks,
    aeoSummary: "",
    seoSummary: "",
    headers,
    hasLlmsTxt,
    clientBundleSnippet,
    proxyFixSnippet: DEFAULT_PROXY_FIX,
    scannedAt: new Date().toISOString(),
  };
}

export async function generateAiSummaries(
  url: string,
  html: string,
  hasLlmsTxt: boolean,
  headers: Record<string, string>
): Promise<{ aeoSummary: string; seoSummary: string }> {
  const { generateScanSummaries } = await import("@/lib/agent/summary");
  const result = await generateScanSummaries({
    url,
    html,
    hasLlmsTxt,
    headers,
    scanType: "full",
  });
  return { aeoSummary: result.aeoSummary, seoSummary: result.seoSummary };
}
