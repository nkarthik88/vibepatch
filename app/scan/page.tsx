"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Bot, Lock, Sparkles } from "lucide-react";
import { ComingSoonModal } from "@/components/coming-soon-modal";
import { createClient } from "@/lib/supabase/client";
import { CodeDiff } from "@/components/code-diff";
import { AgentTerminal } from "@/components/scan/agent-terminal";
import { LeakRow } from "@/components/scan/leak-row";
import { ScanScorePanel } from "@/components/scan/scan-score-panel";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { AgentStep, JobStatus } from "@/lib/agent/types";
import type { ScanResult } from "@/lib/types";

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

function ScanContent() {
  const searchParams = useSearchParams();
  const url = searchParams.get("url") || "https://example.com";
  const scanType = searchParams.get("type") || "full";

  const [jobState, setJobState] = useState<JobPollState | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [comingSoonOpen, setComingSoonOpen] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? "");
    });
  }, []);

  const pollJob = useCallback(async (jobId: string): Promise<JobPollState | null> => {
    const res = await fetch(`/api/jobs/${jobId}`);
    if (!res.ok) return null;
    const data = await res.json();
    return {
      jobId,
      status: data.job.status,
      steps: data.steps ?? [],
      error: data.job.error,
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout>;

    async function startScan() {
      setLoading(true);
      setError(null);
      setResult(null);
      setJobState(null);

      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, scanType }),
        });

        if (!res.ok) throw new Error("Failed to enqueue scan");

        const { jobId } = await res.json();

        void fetch(`/api/jobs/${jobId}/run`, { method: "POST" }).catch((runError) => {
          console.error("Failed to start agent job run:", runError);
        });

        const poll = async () => {
          if (cancelled) return;
          const state = await pollJob(jobId);
          if (!state) {
            setError("Failed to poll job status");
            setLoading(false);
            return;
          }

          setJobState(state);

          if (state.status === "completed") {
            const jobRes = await fetch(`/api/jobs/${jobId}`);
            const jobData = await jobRes.json();
            setResult(jobData.job.output as ScanResult);
            setLoading(false);
            return;
          }

          if (state.status === "failed") {
            setError(state.error || "Scan job failed");
            setLoading(false);
            return;
          }

          pollTimer = setTimeout(poll, 1500);
        };

        await poll();
      } catch {
        setError("Scan failed. Please try again.");
        setLoading(false);
      }
    }

    startScan();

    return () => {
      cancelled = true;
      clearTimeout(pollTimer);
    };
  }, [url, scanType, pollJob]);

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
          <h1 className="text-4xl font-extrabold tracking-[-1.2px]">Security Report</h1>
        </div>

        <AgentTerminal
          steps={jobState?.steps ?? []}
          url={url}
          loading
        />
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <AlertTriangle className="h-8 w-8 text-primary" />
        <p>{error || "Something went wrong"}</p>
        <Button asChild>
          <Link href="/">Try again</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="animate-fade-up mx-auto max-w-7xl px-4 py-11 sm:px-8">
      <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="mb-1.5 text-xs font-semibold tracking-[0.5px] text-[#A1A1AA]">
            Scan Complete · {getDomain(result.url)}
          </div>
          <h1 className="text-4xl font-extrabold tracking-[-1.2px]">Security Report</h1>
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

      {jobState && jobState.steps.length > 0 && (
        <div className="mb-5">
          <AgentTerminal steps={jobState.steps} url={url} />
        </div>
      )}

      <div className="mb-5">
        <ScanScorePanel score={result.healthScore} leaks={result.leaks} />
      </div>

      <div className="mb-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold">
            <Bot className="h-4 w-4 text-primary" />
            AEO Summary
          </div>
          <p className="text-sm leading-relaxed text-muted">{result.aeoSummary}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold">
            <Lock className="h-4 w-4 text-primary" />
            SEO Summary
          </div>
          <p className="text-sm leading-relaxed text-muted">{result.seoSummary}</p>
        </div>
      </div>

      <section className="mb-5">
        <h2 className="mb-3 text-lg font-bold">
          Key leaks found ({result.leaks.length})
        </h2>
        <div className="flex flex-col gap-2.5">
          {result.leaks.map((leak) => (
            <LeakRow key={leak.id} leak={leak} />
          ))}
        </div>
      </section>

      <section className="mb-8">
        <CodeDiff
          before={result.clientBundleSnippet || "// No client bundle snippet"}
          after={result.proxyFixSnippet || "// Proxy route will be generated"}
        />
      </section>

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
