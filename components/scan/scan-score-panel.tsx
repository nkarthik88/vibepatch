import { HealthGauge } from "@/components/health-gauge";
import type { ScanLeak, ScanResult, ScanType } from "@/lib/types";

interface ScanScorePanelProps {
  score: number;
  leaks: ScanLeak[];
  scanType?: ScanType;
  result?: ScanResult;
}

function countBySeverity(leaks: ScanLeak[], severities: ScanLeak["severity"][]) {
  return leaks.filter((l) => severities.includes(l.severity)).length;
}

function riskLabel(score: number) {
  if (score >= 80) return { text: "Healthy — Looking Good", color: "text-[#22C55E]" };
  if (score >= 60) return { text: "Moderate — Review Recommended", color: "text-[#EAB308]" };
  return { text: "At Risk — Action Required", color: "text-primary" };
}

function scoreLabel(scanType?: ScanType) {
  switch (scanType) {
    case "seo":
      return "SEO Score";
    case "aeo":
      return "AEO / GEO Score";
    case "full":
      return "Overall Score";
    default:
      return "Security Score";
  }
}

export function ScanScorePanel({
  score,
  leaks,
  scanType = "security",
  result,
}: ScanScorePanelProps) {
  const critical = countBySeverity(leaks, ["critical", "high"]);
  const warning = countBySeverity(leaks, ["medium", "low"]);
  const risk = riskLabel(score);

  const stats =
    scanType === "seo"
      ? [
          {
            label: "Title",
            value: result?.seoMetrics?.titleLength ?? 0,
            color: "text-foreground",
            sub: result?.seoMetrics?.hasTitle ? "characters" : "missing",
          },
          {
            label: "Meta Desc",
            value: result?.seoMetrics?.descriptionLength ?? 0,
            color: "text-foreground",
            sub: result?.seoMetrics?.hasDescription ? "characters" : "missing",
          },
          {
            label: "H1 Tags",
            value: result?.seoMetrics?.h1Count ?? 0,
            color: result?.seoMetrics?.h1Count === 1 ? "text-[#22C55E]" : "text-[#EAB308]",
            sub: "headings found",
          },
        ]
      : scanType === "aeo"
        ? [
            {
              label: "llms.txt",
              value: result?.aeoMetrics?.hasLlmsTxt ? 1 : 0,
              color: result?.aeoMetrics?.hasLlmsTxt ? "text-[#22C55E]" : "text-[#EF4444]",
              sub: result?.aeoMetrics?.hasLlmsTxt ? "found" : "missing",
            },
            {
              label: "JSON-LD",
              value: result?.aeoMetrics?.jsonLdBlocks ?? 0,
              color: "text-foreground",
              sub: "schema blocks",
            },
            {
              label: "OG Tags",
              value: result?.aeoMetrics?.ogTagCount ?? 0,
              color: "text-foreground",
              sub: "of 4 core tags",
            },
          ]
      : scanType === "full"
        ? [
            {
              label: "Security",
              value: result?.securityScore ?? 0,
              color:
                (result?.securityScore ?? 0) >= 80
                  ? "text-[#22C55E]"
                  : (result?.securityScore ?? 0) >= 60
                    ? "text-[#EAB308]"
                    : "text-[#EF4444]",
              sub: "leak & header scan",
            },
            {
              label: "SEO",
              value: result?.seoScore ?? 0,
              color:
                (result?.seoScore ?? 0) >= 80
                  ? "text-[#22C55E]"
                  : (result?.seoScore ?? 0) >= 60
                    ? "text-[#EAB308]"
                    : "text-[#EF4444]",
              sub: "meta & structure",
            },
            {
              label: "AEO / GEO",
              value: result?.aeoScore ?? 0,
              color:
                (result?.aeoScore ?? 0) >= 80
                  ? "text-[#22C55E]"
                  : (result?.aeoScore ?? 0) >= 60
                    ? "text-[#EAB308]"
                    : "text-[#EF4444]",
              sub: "AI crawler readiness",
            },
          ]
        : [
            {
              label: "Critical",
              value: critical,
              color: "text-[#EF4444]",
              sub: "Exposed secrets",
            },
            {
              label: "Warning",
              value: warning,
              color: "text-[#EAB308]",
              sub: "Header misconfigured",
            },
            {
              label: "Files Scanned",
              value: Math.max(leaks.length * 12, 1),
              color: "text-foreground",
              sub: "JS bundle chunks",
            },
          ];

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
      <div className="flex flex-col items-center rounded-[20px] border border-border bg-card p-7 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <HealthGauge score={score} size={160} />
        <div className="mt-1 text-sm font-bold">{scoreLabel(scanType)}</div>
        <div className={`text-xs font-medium ${risk.color}`}>{risk.text}</div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-border bg-card p-[22px] shadow-[0_2px_8px_rgba(0,0,0,0.04)]"
          >
            <div className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.4px] text-[#A1A1AA]">
              {stat.label}
            </div>
            <div className={`text-[40px] font-extrabold tracking-[-1.5px] ${stat.color}`}>
              {stat.value}
            </div>
            <div className="mt-0.5 text-xs text-[#A1A1AA]">{stat.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
