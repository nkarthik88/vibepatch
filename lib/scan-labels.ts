import type { ScanType } from "@/lib/types";

export function reportTitle(scanType: ScanType): string {
  switch (scanType) {
    case "seo":
      return "SEO Report";
    case "aeo":
      return "AEO / GEO Report";
    case "full":
      return "Full Audit Report";
    default:
      return "Security Report";
  }
}

export function leaksSectionTitle(scanType: ScanType): string {
  switch (scanType) {
    case "seo":
      return "SEO issues found";
    case "aeo":
      return "AEO / GEO issues found";
    case "full":
      return "Issues found";
    default:
      return "Key leaks found";
  }
}

export function shouldShowSeoSummary(scanType: ScanType): boolean {
  return scanType === "seo" || scanType === "full";
}

export function shouldShowAeoSummary(scanType: ScanType): boolean {
  return scanType === "aeo" || scanType === "full";
}
