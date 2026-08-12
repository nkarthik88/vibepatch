"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bot, Lock, Sparkles } from "lucide-react";
import { ComingSoonModal } from "@/components/coming-soon-modal";
import { createClient } from "@/lib/supabase/client";
import { CodeDiff } from "@/components/code-diff";
import { AgentTerminal, type TerminalLog } from "@/components/scan/agent-terminal";
import { LeakRow } from "@/components/scan/leak-row";
import { ScanScorePanel } from "@/components/scan/scan-score-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AgentStep, JobStatus } from "@/lib/agent/types";
import type { ScanResult, ScanType } from "@/lib/types";
import {
  leaksSectionTitle,
  reportTitle,
  shouldShowAeoSummary,
  shouldShowSeoSummary,
} from "@/lib/scan-labels";

const POLL_INTERVAL_MS = 1500;
const POLL_TIMEOUT_MS = 120_000;
const RUN_TIMEOUT_MS = 55_000;

interface JobPollState {
  jobId: string;
  status: JobStatus;
  steps: AgentStep[];
  error?: string;
}

function getDomain(url: string) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function ScanContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlParam = searchParams.get("url");
  const url = urlParam || "";
  const scanType = (searchParams.get("type") || "security") as ScanType;

  const [jobState, setJobState] = useState<JobPollState | null>(null);
  const [localLogs, setLocalLogs] = useState<TerminalLog[]>([]);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [comingSoonOpen, setComingSoonOpen] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  const pushLog = useCallback((step: string, status: TerminalLog["status"]) => {
    setLocalLogs((prev) => [
      ...prev,
      { id: `${Date.now()}-${prev.length}`, step, status },
    ]);
  }, []);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? "");
    });
  }, []);

  const pollJob = useCallback(async (jobId: string): Promise<JobPollState | null> => {
    const res = await fetch(`/api/jobs/${jobId}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Failed to poll job (${res.status})`);
    }
    const data = await res.json();
    return {
      jobId,
      status: data.job.status,
      steps: data.steps ?? [],
      error: data.job.error,
    };
  }, []);

  useEffect(() => {
    if (!urlParam) {
      router.replace("/config");
    }
  }, [urlParam, router]);

  useEffect(() => {
    if (!url) return;

    let cancelled = false;

    async function failScan(message: string) {
      if (cancelled) return;
      pushLog(message, "failed");
      setFailed(true);
      setError(message);
      setLoading(false);
    }

    async function startScan() {
      setLoading(true);
      setFailed(false);
      setError(null);
      setResult(null);
      setJobState(null);
      setLocalLogs([]);

      try {
        pushLog("Submitting scan request...", "running");

        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, scanType }),
        });

        const enqueueData = await res.json().catch(() => ({}));

        if (!res.ok) {
          await failScan(enqueueData.error || "Failed to enqueue scan");
          return;
        }

        const { jobId } = enqueueData as { jobId?: string };
        if (!jobId) {
          await failScan("Scan API did not return a job ID");
          return;
        }

        pushLog(`Job created (${jobId.slice(0, 8)}...)`, "completed");
        pushLog("Starting agent worker...", "running");

        const runPromise = (async () => {
          try {
            const runRes = await fetchWithTimeout(
              `/api/jobs/${jobId}/run`,
              { method: "POST" },
              RUN_TIMEOUT_MS
            );
            const runData = await runRes.json().catch(() => ({}));

            if (!runRes.ok) {
              const message =
                (runData as { error?: string }).error ||
                `Agent worker failed (${runRes.status})`;
              pushLog(message, "failed");
              return { ok: false as const, message };
            }

            pushLog("Agent worker finished", "completed");
            return { ok: true as const };
          } catch (runError) {
            const message =
              runError instanceof Error && runError.name === "AbortError"
                ? "Agent worker timed out after 55s"
                : runError instanceof Error
                  ? runError.message
                  : "Agent worker request failed";
            pushLog(message, "failed");
            return { ok: false as const, message };
          }
        })();

        const pollStart = Date.now();
        let runResult: { ok: boolean; message?: string } | null = null;

        while (!cancelled) {
          if (Date.now() - pollStart > POLL_TIMEOUT_MS) {
            await failScan("Scan timed out waiting for agent results (120s)");
            return;
          }

          try {
            const state = await pollJob(jobId);
            if (state) {
              setJobState(state);

              if (state.status === "completed") {
                const jobRes = await fetch(`/api/jobs/${jobId}`);
                const jobData = await jobRes.json();
                setResult(jobData.job.output as ScanResult);
                setLoading(false);
                return;
              }

              if (state.status === "failed") {
                await failScan(state.error || "Scan job failed");
                return;
              }
            }
          } catch (pollError) {
            const message =
              pollError instanceof Error
                ? pollError.message
                : "Failed to poll job status";
            await failScan(message);
            return;
          }

          if (!runResult) {
            runResult = await Promise.race([
              runPromise,
              sleep(POLL_INTERVAL_MS).then(() => null),
            ]);

            if (runResult && !runResult.ok) {
              const latest = await pollJob(jobId).catch(() => null);
              if (latest?.status === "failed") {
                await failScan(latest.error || runResult.message || "Scan failed");
                return;
              }
              if (latest?.status !== "completed") {
                await failScan(runResult.message || "Agent worker failed");
                return;
              }
            }
          } else {
            await sleep(POLL_INTERVAL_MS);
          }
        }
      } catch (scanError) {
        const message =
          scanError instanceof Error ? scanError.message : "Scan failed. Please try again.";
        await failScan(message);
      }
    }

    void startScan();

    return () => {
      cancelled = true;
    };
  }, [url, scanType, pollJob, pushLog]);

  if (!url) {
    return <div className="p-12 text-center text-muted">Redirecting to scan setup...</div>;
  }

  const handleAutoFixClick = () => {
    setComingSoonOpen(true);
  };

  if (loading) {
    return (
      <div className="animate-fade-up mx-auto max-w-7xl px-4 py-11 sm:px-8">
        <div className="mb-10">
          <div className="mb-1.5 text-xs font-semibold tracking-[0.5px] text-[#A1A1AA]">
            Scanning · {getDomain(url)}
          </div>
          <h1 className="text-4xl font-extrabold tracking-[-1.2px]">
            {reportTitle(scanType)}
          </h1>
        </div>

        <AgentTerminal
          steps={jobState?.steps ?? []}
          localLogs={localLogs}
          url={url}
          loading
          failed={failed}
          errorMessage={error}
        />
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-11 sm:px-8">
        <AgentTerminal
          steps={jobState?.steps ?? []}
          localLogs={localLogs}
          url={url}
          loading={false}
          failed
          errorMessage={error}
        />
        <div className="mt-8 flex flex-col items-center justify-center gap-4">
          <AlertTriangle className="h-8 w-8 text-primary" />
          <p className="text-center text-sm text-muted">{error || "Something went wrong"}</p>
          <Button asChild>
            <Link href="/">Try again</Link>
          </Button>
        </div>
      </div>
    );
  }

  const effectiveType = (result.scanType ?? scanType) as ScanType;
  const showSeo = shouldShowSeoSummary(effectiveType);
  const showAeo = shouldShowAeoSummary(effectiveType);
  const showCodeDiff = effectiveType === "security" || effectiveType === "full";

  return (
    <div className="animate-fade-up mx-auto max-w-7xl px-4 py-11 sm:px-8">
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1.5 text-xs font-semibold tracking-[0.5px] text-[#A1A1AA]">
            Scan Complete · {getDomain(result.url)} · {effectiveType.toUpperCase()}
          </div>
          <h1 className="text-4xl font-extrabold tracking-[-1.2px]">
            {reportTitle(effectiveType)}
          </h1>
        </div>
        <Button
          size="lg"
          onClick={handleAutoFixClick}
          className="rounded-[10px] bg-primary px-[22px] py-[13px] text-sm font-bold hover:bg-primary-hover"
        >
          <Sparkles className="h-4 w-4" />
          Auto-Fix with AI Agent
          <Badge variant="secondary" className="ml-1 bg-white/20 text-white">
            Coming soon
          </Badge>
        </Button>
      </div>

      {((jobState && jobState.steps.length > 0) || localLogs.length > 0) && (
        <div className="mb-5">
          <AgentTerminal steps={jobState?.steps ?? []} localLogs={localLogs} url={url} />
        </div>
      )}

      <div className="mb-5">
        <ScanScorePanel
          score={result.healthScore}
          leaks={result.leaks}
          scanType={effectiveType}
          result={result}
        />
      </div>

      <div
        className={`mb-5 grid gap-4 ${showSeo && showAeo ? "lg:grid-cols-2" : "grid-cols-1"}`}
      >
        {showAeo && (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold">
              <Bot className="h-4 w-4 text-primary" />
              AEO / GEO Summary
              {result.aeoScore != null && result.aeoScore > 0 && (
                <Badge variant="secondary">{result.aeoScore}/100</Badge>
              )}
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
              {result.aeoSummary}
            </p>
          </div>
        )}
        {showSeo && (
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold">
              <Lock className="h-4 w-4 text-primary" />
              SEO Summary
              {result.seoScore != null && result.seoScore > 0 && (
                <Badge variant="secondary">{result.seoScore}/100</Badge>
              )}
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-muted">
              {result.seoSummary}
            </p>
          </div>
        )}
      </div>

      {(effectiveType === "security" || effectiveType === "full") && (
        <section className="mb-5">
          <h2 className="mb-3 text-lg font-bold">
            {leaksSectionTitle(effectiveType)} ({result.leaks.length})
          </h2>
          {result.leaks.length === 0 ? (
            <p className="text-sm text-muted">No critical security leaks detected.</p>
          ) : (
            <div className="flex flex-col gap-2.5">
              {result.leaks.map((leak) => (
                <LeakRow key={leak.id} leak={leak} />
              ))}
            </div>
          )}
        </section>
      )}

      {showCodeDiff && (
        <section className="mb-8">
          <CodeDiff
            before={result.clientBundleSnippet || "// No client bundle snippet"}
            after={result.proxyFixSnippet || "// Proxy route will be generated"}
          />
        </section>
      )}

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
        <Button
          size="lg"
          onClick={handleAutoFixClick}
          className="rounded-xl bg-primary px-8 font-bold hover:bg-primary-hover"
        >
          <Sparkles className="h-4 w-4" />
          Auto-Fix with AI Agent
          <Badge variant="secondary" className="ml-1">
            Coming soon
          </Badge>
        </Button>
        <Button variant="outline" size="lg" disabled className="rounded-xl opacity-60">
          Open GitHub PR — Private beta
        </Button>
      </div>

      <ComingSoonModal
        open={comingSoonOpen}
        onOpenChange={setComingSoonOpen}
        scannedUrl={result.url}
        userEmail={userEmail || "your email"}
        feature="auto_fix"
      />
    </div>
  );
}

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted">Loading...</div>}>
      <ScanContent />
    </Suspense>
  );
}
