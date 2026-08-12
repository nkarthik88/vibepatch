import { describe, expect, it } from "vitest";
import {
  buildDeterministicAeoSummary,
  buildDeterministicSeoSummary,
  parseSeoSignals,
} from "@/lib/agent/summary";

const SAMPLE_HTML = `<!DOCTYPE html>
<html>
<head>
  <title>CheckVibe — Website Security Scanner</title>
  <meta name="description" content="Scan your site for security issues and SEO gaps with CheckVibe." />
  <meta property="og:title" content="CheckVibe" />
  <meta property="og:description" content="Security scanner" />
  <link rel="canonical" href="https://checkvibe.dev/" />
</head>
<body>
  <main>
    <h1>Scan your website</h1>
    <script type="application/ld+json">{"@type":"WebSite","name":"CheckVibe"}</script>
  </main>
</body>
</html>`;

describe("parseSeoSignals", () => {
  it("extracts title, description, h1, and canonical", () => {
    const signals = parseSeoSignals(SAMPLE_HTML);
    expect(signals.title).toContain("CheckVibe");
    expect(signals.description).toContain("Scan your site");
    expect(signals.h1Count).toBe(1);
    expect(signals.canonical).toBe("https://checkvibe.dev/");
  });
});

describe("deterministic summaries", () => {
  it("never returns AI unavailable message for SEO", () => {
    const { summary, score } = buildDeterministicSeoSummary(
      SAMPLE_HTML,
      "https://checkvibe.dev/",
      {}
    );
    expect(summary).toContain("SEO Score:");
    expect(summary).not.toContain("AI summary unavailable");
    expect(score).toBeGreaterThan(0);
  });

  it("never returns AI unavailable message for AEO", () => {
    const { summary, score } = buildDeterministicAeoSummary(
      SAMPLE_HTML,
      "https://checkvibe.dev/",
      false,
      {}
    );
    expect(summary).toContain("AEO / GEO Readiness Score:");
    expect(summary).not.toContain("AI summary unavailable");
    expect(score).toBeGreaterThan(0);
  });
});
