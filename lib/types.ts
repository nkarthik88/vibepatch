export type ScanType = "security" | "aeo" | "seo" | "full";

export interface ScanLeak {
  id: string;
  severity: "critical" | "high" | "medium" | "low";
  title: string;
  description: string;
  file?: string;
  line?: number;
}

export interface ScanResult {
  url: string;
  healthScore: number;
  leaks: ScanLeak[];
  aeoSummary: string;
  seoSummary: string;
  headers: Record<string, string>;
  hasLlmsTxt: boolean;
  scanType?: ScanType;
  securityScore?: number;
  seoScore?: number;
  aeoScore?: number;
  seoMetrics?: {
    titleLength: number;
    descriptionLength: number;
    h1Count: number;
    hasTitle: boolean;
    hasDescription: boolean;
  };
  aeoMetrics?: {
    jsonLdBlocks: number;
    ogTagCount: number;
    hasLlmsTxt: boolean;
  };
  clientBundleSnippet?: string;
  proxyFixSnippet?: string;
  scannedAt: string;
}

export interface Repository {
  id: string;
  name: string;
  fullName: string;
  private: boolean;
  lastScan?: string;
  healthScore?: number;
}

export interface PRHistoryItem {
  id: string;
  repo: string;
  title: string;
  status: "open" | "merged" | "closed";
  createdAt: string;
  url: string;
}
