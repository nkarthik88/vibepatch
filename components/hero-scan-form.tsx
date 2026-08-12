"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Link2, Loader2 } from "lucide-react";
import { AuthSignInModal } from "@/components/auth-signin-modal";
import {
  HOME_SCAN_TYPES,
  buildScanPath,
  getUser,
  type HomeScanType,
} from "@/lib/auth";
import { cn } from "@/lib/utils";

export function HeroScanForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [url, setUrl] = useState("");
  const [scanType, setScanType] = useState<HomeScanType>("security");
  const [loading, setLoading] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState("/scan");
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    if (searchParams.get("error") === "auth") {
      setAuthError(true);
    }

    if (searchParams.get("auth") === "required") {
      const next = searchParams.get("next") ?? "/scan";
      setPendingPath(next);
      setAuthModalOpen(true);
    }
  }, [searchParams]);

  const normalizeUrl = (raw: string) => {
    let normalized = raw.trim();
    if (!normalized.startsWith("http")) {
      normalized = `https://${normalized}`;
    }
    return normalized;
  };

  const handleRunScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const normalizedUrl = normalizeUrl(url);
    const scanPath = buildScanPath(normalizedUrl, scanType);

    setLoading(true);
    const user = await getUser();

    if (user) {
      router.push(scanPath);
      return;
    }

    setPendingPath(scanPath);
    setAuthModalOpen(true);
    setLoading(false);
  };

  return (
    <>
      <form onSubmit={handleRunScan} className="w-full max-w-[500px]">
        <div className="flex overflow-hidden rounded-xl border border-border bg-card shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex flex-1 items-center gap-2.5 px-4 py-3.5">
            <Link2 className="h-4 w-4 shrink-0 text-[#A1A1AA]" strokeWidth={2} />
            <input
              type="text"
              placeholder="https://my-app.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full bg-transparent font-mono text-[13px] text-foreground placeholder:text-[#A1A1AA] focus:outline-none"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="shrink-0 bg-primary px-5 py-3.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              "Start Scan Free →"
            )}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {HOME_SCAN_TYPES.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setScanType(option.id)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition-all",
                scanType === option.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted hover:border-primary/30"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs font-medium text-[#A1A1AA]">
          Free for public repos · No credit card required
        </p>

        {authError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            Google sign-in failed. Please try again — if it keeps failing, confirm Supabase
            redirect URL is set to <code className="font-mono text-xs">/auth/callback</code>.
          </p>
        )}
      </form>

      <AuthSignInModal
        open={authModalOpen}
        onOpenChange={setAuthModalOpen}
        nextPath={pendingPath}
      />
    </>
  );
}
