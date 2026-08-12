import type { AgentStep } from "@/lib/agent/types";

interface AgentTerminalProps {
  steps: AgentStep[];
  url?: string;
  loading?: boolean;
}

function statusColor(status: string) {
  if (status === "completed") return "text-[#22C55E]";
  if (status === "failed") return "text-[#EF4444]";
  if (status === "running") return "text-primary";
  return "text-[#52525B]";
}

export function AgentTerminal({ steps, url, loading }: AgentTerminalProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
      <div className="flex items-center gap-1.5 border-b border-muted-bg bg-[#FAFAFA] px-4 py-3">
        <div className="h-[11px] w-[11px] rounded-full bg-[#FCA5A5]" />
        <div className="h-[11px] w-[11px] rounded-full bg-[#FDE68A]" />
        <div className="h-[11px] w-[11px] rounded-full bg-[#BBF7D0]" />
        <span className="ml-2 font-mono text-[11px] text-[#A1A1AA]">vibepatch — agent</span>
        {loading && (
          <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-primary">
            <span className="inline-block h-[6px] w-[6px] animate-pulse-dot rounded-full bg-[#22C55E]" />
            running
          </span>
        )}
      </div>
      <div className="max-h-64 space-y-0 overflow-y-auto p-5 font-mono text-[12.5px] leading-[1.9]">
        {url && (
          <div className="text-[#A1A1AA]">$ vibepatch scan {url}</div>
        )}
        {steps.length === 0 && loading && (
          <div className="animate-term-line text-[#52525B] opacity-0">
            ▸ Starting agent scan...
          </div>
        )}
        {steps.map((step, i) => (
          <div
            key={step.id}
            className={`animate-term-line opacity-0 ${statusColor(step.status)}`}
            style={{ animationDelay: `${i * 0.15}s` }}
          >
            ▸ {step.tool_name ? `[${step.tool_name}] ` : ""}
            {step.step}
            {step.status === "failed" && " — failed"}
          </div>
        ))}
        {loading && steps.length > 0 && (
          <div className="flex items-center gap-2 text-[#A1A1AA]">
            <span className="inline-block h-[7px] w-[7px] animate-pulse-dot rounded-full bg-[#22C55E]" />
            Processing...
          </div>
        )}
      </div>
    </div>
  );
}
