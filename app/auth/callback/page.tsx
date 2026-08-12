"use client";

import { Suspense, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const NEXT_STORAGE_KEY = "vibepatch_auth_next";

function getSafeNextPath(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) {
    return "/dashboard";
  }
  return next;
}

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const run = async () => {
      const code = searchParams.get("code");
      const nextFromQuery = searchParams.get("next");
      const nextFromStorage =
        typeof window !== "undefined"
          ? sessionStorage.getItem(NEXT_STORAGE_KEY)
          : null;

      const next = getSafeNextPath(nextFromQuery ?? nextFromStorage);

      const hashParams = new URLSearchParams(
        typeof window !== "undefined" ? window.location.hash.slice(1) : ""
      );
      const hashError = hashParams.get("error_description");

      if (!code) {
        if (hashError) {
          console.error("[auth/callback] OAuth error:", hashError);
        }
        router.replace("/?error=auth");
        return;
      }

      const supabase = createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);

      sessionStorage.removeItem(NEXT_STORAGE_KEY);

      if (error) {
        console.error("[auth/callback] exchangeCodeForSession failed:", error.message);
        router.replace("/?error=auth");
        return;
      }

      router.replace(next);
    };

    void run();
  }, [router, searchParams]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <p className="text-sm text-muted">Signing you in with Google…</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center text-muted">
          Loading…
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
