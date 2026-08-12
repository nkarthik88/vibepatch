import type { AgentStep } from "@/lib/agent/types";

export interface TerminalLog {
  id: string;
  step: string;
  status: "pending" | "running" | "completed" | "failed";
  tool_name?: string | null;
}

interface AgentTerminalProps {
  steps: AgentStep[];
  url?: string;
  loading?: boolean;
  failed?: boolean;
  localLogs?: TerminalLog[];
  errorMessage?: string | null;
}

function statusColor(status: string) {
  if (status === "completed") return "text-[#22C55E]";
  if (status === "failed") return "text-[#EF4444]";
  if (status === "running") return "text-primary";
  return "text-[#52525B]";
}

export function AgentTerminal({
  steps,
  url,
  loading,
  failed,
  localLogs = [],
  errorMessage,
}: AgentTerminalProps) {
  const displaySteps: TerminalLog[] = [
    ...localLogs,
    ...steps.map((step) => ({
      id: step.id,
      step: step.step,
      status: step.status,
      tool_name: step.tool_name,
    })),
  ];

  const showSpinner = loading && !failed;

  const hasRunningStep = displaySteps.some((step) => step.status === "running");

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
      <div className="flex items-center gap-1.5 border-b border-muted-bg bg-[#FAFAFA] px-4 py-3">
        <div className="h-[11px] w-[11px] rounded-full bg-[#FCA5A5]" />
        <div className="h-[11px] w-[11px] rounded-full bg-[#FDE68A]" />
        <div className="h-[11px] w-[11px] rounded-full bg-[#BBF7D0]" />
        <span className="ml-2 font-mono text-[11px] text-[#A1A1AA]">vibepatch — agent</span>
        {failed ? (
          <span className="ml-auto font-mono text-[10px] font-semibold text-[#EF4444]">
            failed
          </span>
        ) : showSpinner ? (
          <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-primary">
            <span className="inline-block h-[6px] w-[6px] animate-pulse-dot rounded-full bg-[#22C55E]" />
            running
          </span>
        ) : null}
      </div>
      <div className="max-h-64 space-y-0 overflow-y-auto p-5 font-mono text-[12.5px] leading-[1.9]">
        {url && <div className="text-[#A1A1AA]">$ vibepatch scan {url}</div>}

        {displaySteps.length === 0 && showSpinner && (
          <div className="text-[#52525B]">▸ Starting agent scan...</div>
        )}

        {displaySteps.map((step, i) => (
          <div key={step.id} className={statusColor(step.status)}>
            ▸ {step.tool_name ? `[${step.tool_name}] ` : ""}
            {step.step}
            {step.status === "failed" && " — failed"}
          </div>
        ))}

        {errorMessage && (
          <div className="mt-2 text-[#EF4444]">▸ Error: {errorMessage}</div>
        )}

        {showSpinner && (displaySteps.length === 0 || hasRunningStep) && (
          <div className="flex items-center gap-2 text-[#A1A1AA]">
            <span className="inline-block h-[7px] w-[7px] animate-pulse-dot rounded-full bg-[#22C55E]" />
            Processing...
          </div>
        )}
      </div>
    </div>
  );
}
