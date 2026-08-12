import type { ScanType } from "@/lib/types";

const ANTHROPIC_TIMEOUT_MS = 12_000;
const ANTHROPIC_MODEL = "claude-sonnet-4-20250514";

export interface ParsedSeoSignals {
  title: string | null;
  titleLength: number;
  description: string | null;
  descriptionLength: number;
  h1Count: number;
  h1Texts: string[];
  canonical: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  robots: string | null;
  hasViewport: boolean;
}

export interface ParsedAeoSignals {
  hasLlmsTxt: boolean;
  jsonLdBlocks: number;
  jsonLdTypes: string[];
  ogTags: string[];
  hasArticle: boolean;
  hasMain: boolean;
  semanticTags: string[];
}

export interface SummaryBlock {
  score: number;
  summary: string;
}

function matchMeta(html: string, name: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+name=["']${name}["'][^>]+content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+name=["']${name}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

function matchOg(html: string, property: string): string | null {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']*)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${property}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return match[1].trim();
  }
  return null;
}

export function parseSeoSignals(html: string): ParsedSeoSignals {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch?.[1]?.trim() || null;
  const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)];
  const h1Texts = h1Matches
    .map((m) => m[1].replace(/<[^>]+>/g, "").trim())
    .filter(Boolean)
    .slice(0, 5);
  const canonicalMatch = html.match(
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i
  );

  const description = matchMeta(html, "description");

  return {
    title,
    titleLength: title?.length ?? 0,
    description,
    descriptionLength: description?.length ?? 0,
    h1Count: h1Texts.length,
    h1Texts,
    canonical: canonicalMatch?.[1]?.trim() || null,
    ogTitle: matchOg(html, "og:title"),
    ogDescription: matchOg(html, "og:description"),
    ogImage: matchOg(html, "og:image"),
    robots: matchMeta(html, "robots"),
    hasViewport: /<meta[^>]+name=["']viewport["']/i.test(html),
  };
}

export function parseAeoSignals(html: string, hasLlmsTxt: boolean): ParsedAeoSignals {
  const jsonLdMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const jsonLdTypes: string[] = [];

  for (const match of jsonLdMatches) {
    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (item?.["@type"]) {
          const types = Array.isArray(item["@type"]) ? item["@type"] : [item["@type"]];
          jsonLdTypes.push(...types.map(String));
        }
      }
    } catch {
      // invalid JSON-LD block
    }
  }

  const ogTags = ["og:title", "og:description", "og:image", "og:url"].filter((tag) =>
    new RegExp(`property=["']${tag}["']`, "i").test(html)
  );

  const semanticTags = ["article", "main", "section", "nav", "header", "footer"].filter(
    (tag) => new RegExp(`<${tag}[\\s>]`, "i").test(html)
  );

  return {
    hasLlmsTxt,
    jsonLdBlocks: jsonLdMatches.length,
    jsonLdTypes: [...new Set(jsonLdTypes)].slice(0, 8),
    ogTags,
    hasArticle: /<article[\s>]/i.test(html),
    hasMain: /<main[\s>]/i.test(html),
    semanticTags,
  };
}

export function buildDeterministicSeoSummary(
  html: string,
  url: string,
  _headers: Record<string, string>
): SummaryBlock {
  const signals = parseSeoSignals(html);
  let score = 100;
  const findings: string[] = [];
  const recommendations: string[] = [];

  if (!signals.title) {
    score -= 25;
    findings.push("Missing <title> tag — search engines need a unique page title.");
    recommendations.push("Add a descriptive <title> between 50–60 characters.");
  } else if (signals.titleLength < 30) {
    score -= 12;
    findings.push(`Title is short (${signals.titleLength} chars): "${signals.title.slice(0, 60)}"`);
    recommendations.push("Expand the title to 50–60 characters with primary keywords.");
  } else if (signals.titleLength > 60) {
    score -= 8;
    findings.push(`Title may truncate in SERPs (${signals.titleLength} chars).`);
  } else {
    findings.push(`Title looks good (${signals.titleLength} chars): "${signals.title.slice(0, 80)}"`);
  }

  if (!signals.description) {
    score -= 20;
    findings.push("Missing meta description — Google may auto-generate a snippet.");
    recommendations.push('Add <meta name="description" content="..."> (120–160 chars).');
  } else if (signals.descriptionLength < 70) {
    score -= 10;
    findings.push(`Meta description is short (${signals.descriptionLength} chars).`);
    recommendations.push("Expand meta description to 120–160 characters.");
  } else if (signals.descriptionLength > 160) {
    score -= 6;
    findings.push(`Meta description may truncate (${signals.descriptionLength} chars).`);
  } else {
    findings.push(`Meta description length is solid (${signals.descriptionLength} chars).`);
  }

  if (signals.h1Count === 0) {
    score -= 15;
    findings.push("No <h1> heading found — pages should have exactly one primary H1.");
    recommendations.push("Add a single descriptive <h1> matching the page topic.");
  } else if (signals.h1Count > 1) {
    score -= 8;
    findings.push(`Multiple H1 tags (${signals.h1Count}) — use one primary H1 per page.`);
  } else {
    findings.push(`Single H1 found: "${signals.h1Texts[0]?.slice(0, 80) ?? ""}"`);
  }

  if (!signals.canonical) {
    score -= 10;
    findings.push("No canonical URL — risk of duplicate content in search indexes.");
    recommendations.push(`Add <link rel="canonical" href="${url}">`);
  } else {
    findings.push(`Canonical URL set: ${signals.canonical}`);
  }

  if (!signals.ogTitle || !signals.ogDescription) {
    score -= 8;
    findings.push("Open Graph tags incomplete — social shares may look broken.");
    recommendations.push("Add og:title, og:description, and og:image meta tags.");
  } else {
    findings.push("Open Graph title and description are present.");
  }

  if (!signals.hasViewport) {
    score -= 10;
    findings.push("Missing viewport meta tag — mobile SEO and usability suffer.");
    recommendations.push('Add <meta name="viewport" content="width=device-width, initial-scale=1">');
  }

  if (signals.robots?.includes("noindex")) {
    score -= 20;
    findings.push(`Robots directive blocks indexing: ${signals.robots}`);
  }

  score = Math.max(0, Math.min(100, score));

  const summary = [
    `SEO Score: ${score}/100`,
    "",
    ...findings.map((f) => `• ${f}`),
    recommendations.length > 0 ? "" : null,
    recommendations.length > 0 ? "Recommendations:" : null,
    ...recommendations.map((r) => `→ ${r}`),
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { score, summary };
}

export function buildDeterministicAeoSummary(
  html: string,
  _url: string,
  hasLlmsTxt: boolean,
  headers: Record<string, string>
): SummaryBlock {
  const signals = parseAeoSignals(html, hasLlmsTxt);
  let score = 100;
  const findings: string[] = [];
  const recommendations: string[] = [];

  if (!signals.hasLlmsTxt) {
    score -= 22;
    findings.push("No llms.txt — AI crawlers (ChatGPT, Perplexity) cannot discover site guidance.");
    recommendations.push("Publish /llms.txt with site summary, key pages, and usage policy.");
  } else {
    findings.push("llms.txt is reachable — good signal for AI crawlers.");
  }

  if (signals.jsonLdBlocks === 0) {
    score -= 20;
    findings.push("No JSON-LD structured data — answer engines rely on schema for entity context.");
    recommendations.push("Add Schema.org JSON-LD (Organization, WebSite, FAQPage, or Article).");
  } else {
    findings.push(
      `${signals.jsonLdBlocks} JSON-LD block(s) found${signals.jsonLdTypes.length ? `: ${signals.jsonLdTypes.join(", ")}` : ""}.`
    );
  }

  if (signals.ogTags.length < 3) {
    score -= 12;
    findings.push(`Only ${signals.ogTags.length}/4 core Open Graph tags present.`);
    recommendations.push("Complete og:title, og:description, og:image, and og:url.");
  } else {
    findings.push("Open Graph coverage is strong for AI link previews.");
  }

  if (!signals.hasMain && !signals.hasArticle) {
    score -= 10;
    findings.push("No semantic <main> or <article> landmark — harder for AI to isolate content.");
    recommendations.push("Wrap primary content in <main> and articles in <article>.");
  } else {
    findings.push(`Semantic HTML landmarks: ${signals.semanticTags.join(", ") || "basic structure"}.`);
  }

  const hasCsp = Boolean(headers["content-security-policy"]);
  if (!hasCsp) {
    score -= 5;
    findings.push("No Content-Security-Policy header — minor trust signal for crawlers.");
  }

  score = Math.max(0, Math.min(100, score));

  const summary = [
    `AEO / GEO Readiness Score: ${score}/100`,
    "",
    ...findings.map((f) => `• ${f}`),
    recommendations.length > 0 ? "" : null,
    recommendations.length > 0 ? "Recommendations:" : null,
    ...recommendations.map((r) => `→ ${r}`),
  ]
    .filter((line) => line !== null)
    .join("\n");

  return { score, summary };
}

async function tryAnthropicSummaries(options: {
  url: string;
  html: string;
  hasLlmsTxt: boolean;
  headers: Record<string, string>;
  scanType: ScanType;
}): Promise<{ seoSummary?: string; aeoSummary?: string } | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  const wantsSeo = options.scanType === "seo" || options.scanType === "full";
  const wantsAeo = options.scanType === "aeo" || options.scanType === "full";
  if (!wantsSeo && !wantsAeo) {
    return null;
  }

  const seoSignals = parseSeoSignals(options.html);
  const aeoSignals = parseAeoSignals(options.html, options.hasLlmsTxt);

  const context = `URL: ${options.url}
Title: ${seoSignals.title ?? "missing"}
Meta description: ${seoSignals.description ?? "missing"}
H1 count: ${seoSignals.h1Count}
Canonical: ${seoSignals.canonical ?? "missing"}
llms.txt: ${options.hasLlmsTxt ? "yes" : "no"}
JSON-LD blocks: ${aeoSignals.jsonLdBlocks}
JSON-LD types: ${aeoSignals.jsonLdTypes.join(", ") || "none"}
Open Graph tags: ${aeoSignals.ogTags.join(", ") || "none"}`;

  try {
    const Anthropic = (await import("@anthropic-ai/sdk")).default;
    const client = new Anthropic({ apiKey });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ANTHROPIC_TIMEOUT_MS);

    try {
      const message = await client.messages.create(
        {
          model: ANTHROPIC_MODEL,
          max_tokens: 400,
          messages: [
            {
              role: "user",
              content: `You are an SEO and AEO auditor. Based on the scan data below, write concise actionable summaries.
Return exactly two labeled paragraphs:
SEO: (2-3 sentences with specific fixes)
AEO: (2-3 sentences about AI search / answer engine readiness)

${context}`,
            },
          ],
        },
        { signal: controller.signal }
      );

      const text =
        message.content[0]?.type === "text" ? message.content[0].text : "";

      const seoMatch = text.match(/SEO:\s*([\s\S]*?)(?=AEO:|$)/i);
      const aeoMatch = text.match(/AEO:\s*([\s\S]*?)$/i);

      return {
        seoSummary: wantsSeo ? seoMatch?.[1]?.trim() : undefined,
        aeoSummary: wantsAeo ? aeoMatch?.[1]?.trim() : undefined,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    console.error("[ANTHROPIC_SUMMARY_ERROR]:", error);
    return null;
  }
}

export async function generateScanSummaries(options: {
  url: string;
  html: string;
  hasLlmsTxt: boolean;
  headers: Record<string, string>;
  scanType: ScanType;
}): Promise<{
  seoSummary: string;
  aeoSummary: string;
  seoScore: number;
  aeoScore: number;
}> {
  const seoBlock = buildDeterministicSeoSummary(
    options.html,
    options.url,
    options.headers
  );
  const aeoBlock = buildDeterministicAeoSummary(
    options.html,
    options.url,
    options.hasLlmsTxt,
    options.headers
  );

  let seoSummary = seoBlock.summary;
  let aeoSummary = aeoBlock.summary;
  let seoScore = seoBlock.score;
  let aeoScore = aeoBlock.score;

  if (options.scanType === "security") {
    return {
      seoSummary:
        "SEO audit not included in security-only scan. Run an SEO scan for meta tag and ranking analysis.",
      aeoSummary:
        "AEO/GEO audit not included in security-only scan. Run a GEO/AEO scan for AI crawler readiness.",
      seoScore: 0,
      aeoScore: 0,
    };
  }

  const ai = await tryAnthropicSummaries(options);
  if (ai?.seoSummary && (options.scanType === "seo" || options.scanType === "full")) {
    seoSummary = `${seoSummary}\n\nAI insight: ${ai.seoSummary}`;
  }
  if (ai?.aeoSummary && (options.scanType === "aeo" || options.scanType === "full")) {
    aeoSummary = `${aeoSummary}\n\nAI insight: ${ai.aeoSummary}`;
  }

  if (options.scanType === "seo") {
    aeoSummary =
      "AEO/GEO analysis not included in SEO-only scan. Select GEO/AEO AI Readiness on the homepage for structured data and llms.txt checks.";
  }

  if (options.scanType === "aeo") {
    seoSummary =
      "SEO analysis not included in AEO-only scan. Select SEO on the homepage for meta tag and ranking checks.";
  }

  return { seoSummary, aeoSummary, seoScore, aeoScore };
}
