import { query } from "@anthropic-ai/claude-agent-sdk";
import { getJobContext, runWithJobContext } from "@/lib/agent/context";
import type { AgentJob, AuditJobInput, FixJobInput } from "@/lib/agent/types";
import {
  appendJobStep,
  getJobById,
  getQueuedJobs,
  updateJobStatus,
} from "@/lib/db/jobs";
import { saveScan } from "@/lib/db";
import { generateScanSummaries, parseAeoSignals, parseSeoSignals } from "@/lib/agent/summary";
import {
  createVibePatchMcpServer,
  executeFetchBundle,
  executeGrepLeaks,
  executeOpenGithubPr,
  executePlanProxyFix,
} from "@/lib/agent/tools";
import type { ScanResult } from "@/lib/types";

const DEFAULT_PROXY_SNIPPET = `import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const { endpoint, body } = await req.json();
  const apiKey = process.env.OPENAI_API_KEY;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: \`Bearer \${apiKey}\`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return NextResponse.json(await res.json());
}`;

const SDK_TIMEOUT_MS = 15_000;

async function transitionJob(
  jobId: string,
  status: import("@/lib/agent/types").JobStatus,
  extra?: { output?: Record<string, unknown>; error?: string }
) {
  return updateJobStatus(jobId, { status, ...extra });
}

async function runSdkOrchestrationInner(job: AgentJob, apiKey: string): Promise<boolean> {
  const mcpServer = createVibePatchMcpServer();
  const fixInput = job.input as unknown as FixJobInput;
  const auditInput = job.input as unknown as AuditJobInput;

  const prompt =
    job.type === "audit" || job.type === "batch_audit"
      ? `VibePatch audit job ${job.id}. Execute tools in order: 1) fetch_bundle with url "${auditInput.url}" 2) grep_leaks using the fetched html and bundles. Stop after reporting leaks.`
      : `VibePatch fix job ${job.id}. Execute tools in order: 1) plan_proxy_fix with the leaks from job context 2) open_github_pr for owner "${fixInput.owner}" repo "${fixInput.repo}" using the generated proxy code. Leaks: ${JSON.stringify(fixInput.leaks ?? [])}`;

  try {
    for await (const message of query({
      prompt,
      options: {
        mcpServers: { vibepatch: mcpServer },
        maxTurns: 10,
        permissionMode: "bypassPermissions",
        allowDangerouslySkipPermissions: true,
        env: {
          ANTHROPIC_API_KEY: apiKey,
          GITHUB_TOKEN: process.env.GITHUB_TOKEN ?? "",
        },
      },
    })) {
      if (message.type === "assistant") {
        const text =
          message.message?.content
            ?.filter((b) => b.type === "text")
            .map((b) => (b.type === "text" ? b.text : ""))
            .join("") ?? "";

        if (text) {
          await appendJobStep(job.id, {
            step: "Agent reasoning",
            status: "completed",
            output: { message: text.slice(0, 1000) },
          });
        }
      }
    }
    return true;
  } catch (error) {
    console.warn("Claude Agent SDK unavailable, using deterministic pipeline:", error);
    await appendJobStep(job.id, {
      step: "Falling back to deterministic tool pipeline",
      status: "completed",
      output: {
        reason: error instanceof Error ? error.message : "SDK unavailable",
      },
    });
    return false;
  }
}

async function runSdkOrchestration(job: AgentJob): Promise<boolean> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return false;

  return Promise.race([
    runSdkOrchestrationInner(job, apiKey),
    new Promise<boolean>((resolve) => {
      setTimeout(() => {
        void appendJobStep(job.id, {
          step: "Agent SDK timed out — using deterministic pipeline",
          status: "completed",
        });
        resolve(false);
      }, SDK_TIMEOUT_MS);
    }),
  ]);
}

async function appendFullAuditStep(
  jobId: string,
  phase: "security" | "seo" | "aeo",
  status: "running" | "completed"
) {
  const labels = {
    security: "Running Security Audit...",
    seo: "Running SEO Audit...",
    aeo: "Running AEO Audit...",
  };

  await appendJobStep(jobId, {
    step: labels[phase],
    status,
  });
}

async function finalizeAuditJob(job: AgentJob): Promise<Record<string, unknown>> {
  const ctx = getJobContext();
  const input = job.input as unknown as AuditJobInput;
  const scanType = input.scanType ?? "full";

  const bundle = ctx.artifacts.bundle;
  const leaks = ctx.artifacts.leaks ?? [];
  const securityScore = ctx.artifacts.healthScore ?? 0;

  if (!bundle) {
    throw new Error("Audit pipeline missing bundle artifacts");
  }

  let aeoSummary = "";
  let seoSummary = "";
  let seoScore = 0;
  let aeoScore = 0;

  if (scanType === "full") {
    await appendFullAuditStep(job.id, "seo", "running");
  }

  await appendJobStep(job.id, {
    step: "Generating scan summaries...",
    status: "running",
  });

  const summaries = await generateScanSummaries({
    url: bundle.url,
    html: bundle.html,
    hasLlmsTxt: bundle.hasLlmsTxt,
    headers: bundle.headers,
    scanType,
  });
  aeoSummary = summaries.aeoSummary;
  seoSummary = summaries.seoSummary;
  seoScore = summaries.seoScore;
  aeoScore = summaries.aeoScore;

  if (scanType === "full") {
    await appendFullAuditStep(job.id, "seo", "completed");
    await appendFullAuditStep(job.id, "aeo", "running");
    await appendFullAuditStep(job.id, "aeo", "completed");
  }

  await appendJobStep(job.id, {
    step: "Generating scan summaries...",
    status: "completed",
  });

  const displayScore =
    scanType === "seo"
      ? seoScore
      : scanType === "aeo"
        ? aeoScore
        : scanType === "full"
          ? Math.round((securityScore + seoScore + aeoScore) / 3)
          : securityScore;

  const seoSignals = parseSeoSignals(bundle.html);
  const aeoSignals = parseAeoSignals(bundle.html, bundle.hasLlmsTxt);

  const scanResult: ScanResult = {
    url: bundle.url,
    healthScore: displayScore,
    leaks,
    aeoSummary,
    seoSummary,
    headers: bundle.headers,
    hasLlmsTxt: bundle.hasLlmsTxt,
    scanType,
    securityScore,
    seoScore,
    aeoScore,
    seoMetrics: {
      titleLength: seoSignals.titleLength,
      descriptionLength: seoSignals.descriptionLength,
      h1Count: seoSignals.h1Count,
      hasTitle: Boolean(seoSignals.title),
      hasDescription: Boolean(seoSignals.description),
    },
    aeoMetrics: {
      jsonLdBlocks: aeoSignals.jsonLdBlocks,
      ogTagCount: aeoSignals.ogTags.length,
      hasLlmsTxt: bundle.hasLlmsTxt,
    },
    clientBundleSnippet:
      bundle.bundles[0]?.content.slice(0, 500) ?? bundle.html.slice(0, 500),
    proxyFixSnippet: ctx.artifacts.proxyCode ?? DEFAULT_PROXY_SNIPPET,
    scannedAt: new Date().toISOString(),
  };

  const saved = await saveScan(scanResult, scanType);

  const output = { ...scanResult, scanId: saved?.id ?? null };

  const finalStepMessage =
    scanType === "full" ? "Full All-in-One Audit complete" : "Scan completed";

  await appendJobStep(job.id, {
    step: finalStepMessage,
    status: "completed",
    output: { healthScore: displayScore, leakCount: leaks.length, scanType },
  });

  await transitionJob(job.id, "completed", { output });

  return output;
}

async function finalizeFixJob(job: AgentJob): Promise<Record<string, unknown>> {
  const ctx = getJobContext();
  const pr = ctx.artifacts.pr;

  if (!pr) {
    throw new Error("Fix pipeline missing PR artifact");
  }

  const output = {
    prUrl: pr.prUrl,
    branch: pr.branch,
    filePath: "app/api/proxy/route.ts",
  };

  await transitionJob(job.id, "completed", { output });
  return output;
}

async function runDeterministicAudit(job: AgentJob): Promise<void> {
  const input = job.input as unknown as AuditJobInput;
  const scanType = input.scanType ?? "full";
  await transitionJob(job.id, "auditing");

  if (scanType === "full") {
    await appendFullAuditStep(job.id, "security", "running");
  } else {
    await appendJobStep(job.id, {
      step: `Fetching HTML from ${input.url}...`,
      status: "running",
    });
  }

  const bundle = await executeFetchBundle(input.url);

  if (scanType === "full") {
    await appendJobStep(job.id, {
      step: "Scanning bundles for leaked secrets...",
      status: "running",
    });
  } else {
    await appendJobStep(job.id, {
      step: "Fetching HTML complete",
      status: "completed",
      output: { bundleCount: bundle.bundles.length },
    });

    await appendJobStep(job.id, {
      step: "Scanning bundles for leaked secrets...",
      status: "running",
    });
  }

  await executeGrepLeaks({ html: bundle.html, bundles: bundle.bundles });

  if (scanType === "full") {
    await appendFullAuditStep(job.id, "security", "completed");
  }

  await finalizeAuditJob(job);
}

async function runDeterministicFix(job: AgentJob): Promise<void> {
  const input = job.input as unknown as FixJobInput;
  const leaks = input.leaks ?? [];

  await transitionJob(job.id, "auditing");
  await transitionJob(job.id, "planning");

  const { proxyCode } = await executePlanProxyFix(
    leaks.map((l) => ({ title: l.title, description: l.description }))
  );

  await transitionJob(job.id, "fixing");
  await transitionJob(job.id, "pr_open");

  await executeOpenGithubPr({
    owner: input.owner,
    repo: input.repo,
    proxyCode,
    leaks: leaks.map((l) => ({ title: l.title })),
  });

  await finalizeFixJob(job);
}

export async function runAgentJob(jobId: string): Promise<void> {
  const job = await getJobById(jobId);
  if (!job) {
    throw new Error(`Job not found: ${jobId}`);
  }

  if (job.status !== "queued") {
    console.log(`[runAgentJob] job ${jobId} skipped — status is ${job.status}`);
    return;
  }

  await runWithJobContext(
    { jobId: job.id, jobType: job.type, input: job.input },
    async () => {
      try {
        await appendJobStep(job.id, {
          step: `Agent loop started (${job.type})`,
          status: "running",
          output: { type: job.type },
        });

        const sdkRan = await runSdkOrchestration(job);
        const ctx = getJobContext();

        const auditReady =
          job.type !== "fix" && ctx.artifacts.bundle && ctx.artifacts.leaks;
        const fixReady = job.type === "fix" && ctx.artifacts.pr;

        if (sdkRan && (auditReady || fixReady)) {
          if (job.type === "fix") {
            await finalizeFixJob(job);
          } else {
            const auditInput = job.input as unknown as AuditJobInput;
            const scanType = auditInput.scanType ?? "full";
            if (scanType === "full") {
              await appendFullAuditStep(job.id, "security", "completed");
            }
            await finalizeAuditJob(job);
          }
          return;
        }

        if (job.type === "fix") {
          await runDeterministicFix(job);
        } else {
          await runDeterministicAudit(job);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Agent job failed";
        console.error(`Agent job ${jobId} failed:`, error);

        await appendJobStep(job.id, {
          step: "Agent job failed",
          status: "failed",
          output: { error: message },
        });

        try {
          await updateJobStatus(job.id, {
            status: "failed",
            error: message,
            incrementAttempt: true,
          });
        } catch {
          // ignore invalid transition
        }

        throw error;
      }
    }
  );
}

export function triggerAgentJob(jobId: string): void {
  void runAgentJob(jobId).catch((error) => {
    console.error(`Background agent job ${jobId} error:`, error);
  });
}

export async function processQueuedJobs(limit = 5): Promise<string[]> {
  const jobs = await getQueuedJobs(limit);
  const processed: string[] = [];

  for (const job of jobs) {
    await runAgentJob(job.id);
    processed.push(job.id);
  }

  return processed;
}
