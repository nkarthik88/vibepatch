import { NextRequest, NextResponse } from "next/server";
import { createJob } from "@/lib/db/jobs";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { owner, repo, leaks, scanId } = body as {
      owner: string;
      repo: string;
      leaks: { title: string; description: string }[];
      scanId?: string;
    };

    if (!owner || !repo) {
      return NextResponse.json(
        { error: "owner and repo are required" },
        { status: 400 }
      );
    }

    const job = await createJob({
      type: "fix",
      input: { owner, repo, leaks: leaks || [] },
      scanId,
    });

    return NextResponse.json(
      { jobId: job.id, status: job.status, runUrl: `/api/jobs/${job.id}/run` },
      { status: 202 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to enqueue fix job";
    console.error("GitHub PR enqueue error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
