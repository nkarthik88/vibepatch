import { NextRequest, NextResponse } from "next/server";
import { appendJobStep, createJob } from "@/lib/db/jobs";
import type { ScanType } from "@/lib/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { url, scanType = "full" } = body as { url: string; scanType?: ScanType };

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 });
    }

    let normalizedUrl = url.trim();
    if (!normalizedUrl.startsWith("http")) {
      normalizedUrl = `https://${normalizedUrl}`;
    }

    try {
      new URL(normalizedUrl);
    } catch {
      return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
    }

    const job = await createJob({
      type: "audit",
      input: { url: normalizedUrl, scanType },
    });

    await appendJobStep(job.id, {
      step: "Job enqueued — waiting for agent worker",
      status: "completed",
    });

    return NextResponse.json(
      { jobId: job.id, status: job.status, runUrl: `/api/jobs/${job.id}/run` },
      { status: 202 }
    );
  } catch (error) {
    console.error("Scan enqueue error:", error);
    return NextResponse.json(
      { error: "Failed to enqueue scan job" },
      { status: 500 }
    );
  }
}
