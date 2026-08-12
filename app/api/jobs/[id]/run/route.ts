import { NextRequest, NextResponse } from "next/server";
import { runAgentJob } from "@/lib/agent/loop";
import { getJobById } from "@/lib/db/jobs";

export const maxDuration = 60;

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: "Job ID is required" }, { status: 400 });
    }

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
      await runAgentJob(id);
    }

    const job = await getJobById(id);
    if (!job) {
      return NextResponse.json({ error: "Job not found after run" }, { status: 404 });
    }

    return NextResponse.json({
      jobId: id,
      status: job.status,
      error: job.error ?? null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run job";
    console.error(`POST /api/jobs/run error:`, error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
