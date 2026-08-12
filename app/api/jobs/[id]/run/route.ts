import { NextRequest, NextResponse } from "next/server";
import { runAgentJob } from "@/lib/agent/loop";
import { appendJobStep, getJobById, updateJobStatus } from "@/lib/db/jobs";

export const maxDuration = 60;

async function markJobFailed(jobId: string, message: string) {
  try {
    await appendJobStep(jobId, {
      step: `Run failed: ${message}`,
      status: "failed",
      output: { error: message },
    });

    const job = await getJobById(jobId);
    if (job && job.status === "queued") {
      await updateJobStatus(jobId, { status: "failed", error: message });
    }
  } catch (markError) {
    console.error(`[jobs/run] failed to mark job ${jobId} as failed:`, markError);
  }
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let jobId: string | undefined;

  try {
    const { id } = await params;
    jobId = id;

    if (!id) {
      return NextResponse.json({ error: "Job ID is required" }, { status: 400 });
    }

    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured on the server");
    }

    const usingServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
    console.log(
      `[jobs/run] starting job=${id} supabaseKey=${usingServiceRole ? "service_role" : "anon"}`
    );

    const existing = await getJobById(id);
    if (!existing) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    if (existing.status === "completed") {
      return NextResponse.json({ jobId: id, status: "completed" });
    }

    if (existing.status === "failed") {
      return NextResponse.json({
        jobId: id,
        status: "failed",
        error: existing.error ?? "Job failed",
      });
    }

    if (existing.status === "queued") {
      await appendJobStep(id, {
        step: "Starting agent scan...",
        status: "running",
      });

      try {
        await runAgentJob(id);
      } catch (runError) {
        const message =
          runError instanceof Error ? runError.message : "Agent execution failed";
        console.error(`[jobs/run] agent execution error for ${id}:`, runError);
        await markJobFailed(id, message);
        return NextResponse.json(
          { jobId: id, status: "failed", error: message },
          { status: 500 }
        );
      }
    }

    const job = await getJobById(id);
    if (!job) {
      return NextResponse.json({ error: "Job not found after run" }, { status: 404 });
    }

    if (job.status === "failed") {
      return NextResponse.json(
        {
          jobId: id,
          status: "failed",
          error: job.error ?? "Job failed",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      jobId: id,
      status: job.status,
      error: job.error ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run job";
    console.error("[jobs/run] fatal error:", error);

    if (jobId) {
      await markJobFailed(jobId, message);
    }

    return NextResponse.json({ error: message, status: "failed" }, { status: 500 });
  }
}
