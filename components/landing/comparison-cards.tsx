const COMPARISONS = [
  {
    name: "CheckVibe",
    price: "$19",
    plan: "Standard",
    highlighted: false,
    features: [
      { text: "Copy-Paste Prompts", included: true },
      { text: "Manual Review Required", included: true },
      { text: "No GitHub Integration", included: false },
      { text: "No MCP Support", included: false },
      { text: "No Auto Fix", included: false },
    ],
  },
  {
    name: "ShipSafe",
    price: "$49",
    plan: "Business",
    highlighted: false,
    features: [
      { text: "PDF Reports", included: true },
      { text: "Email Alerts", included: true },
      { text: "No Auto Remediation", included: false },
      { text: "No MCP Support", included: false },
      { text: "No GitHub PR", included: false },
    ],
  },
  {
    name: "VibePatch AI",
    price: "$24",
    plan: "Pro Plan",
    highlighted: true,
    features: [
      { text: "1-Click Automated GitHub PR", included: true },
      { text: "Unlimited Public Scans", included: true },
      { text: "MCP Terminal Access", included: true },
      { text: "5 Auto PR Fixes/mo", included: true },
      { text: "Real-time Monitoring", included: true },
    ],
  },
] as const;

export function ComparisonCards() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {COMPARISONS.map((item) => (
        <div
          key={item.name}
          className={`relative overflow-hidden rounded-2xl border border-border bg-card p-7 ${
            item.highlighted ? "shadow-[0_4px_16px_rgba(0,0,0,0.06)]" : ""
          }`}
        >
          {item.highlighted && (
            <div className="absolute inset-x-0 top-0 h-[3px] rounded-t-2xl bg-primary" />
          )}
          <div
            className={`mb-4 text-[11px] font-bold uppercase tracking-[0.8px] ${
              item.highlighted ? "text-primary" : "text-[#A1A1AA]"
            }`}
          >
            {item.name}
          </div>
          <div
            className={`mb-0.5 text-[32px] font-extrabold tracking-tight ${
              item.highlighted ? "" : "text-muted"
            }`}
          >
            {item.price}
            <span className="text-[15px] font-medium text-muted">/mo</span>
          </div>
          <div className="mb-5 text-xs text-[#A1A1AA]">{item.plan}</div>
          <div className="flex flex-col gap-2.5">
            {item.features.map((feature) => (
              <div
                key={feature.text}
                className={`flex items-center gap-2 text-[13px] ${
                  !feature.included && !item.highlighted ? "text-muted" : ""
                }`}
              >
                <span
                  className={`text-sm font-bold ${
                    feature.included
                      ? item.highlighted
                        ? "text-primary"
                        : "text-[#A1A1AA]"
                      : "text-[#D4D4D8]"
                  }`}
                >
                  {feature.included ? "✓" : "✗"}
                </span>
                {feature.text}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
