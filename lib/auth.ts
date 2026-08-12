import { createClient } from "@/lib/supabase/client";

export type HomeScanType = "security" | "seo" | "aeo";

export const HOME_SCAN_TYPES: {
  id: HomeScanType;
  label: string;
  description: string;
}[] = [
  {
    id: "security",
    label: "Security Leak",
    description: "Exposed API keys in client bundles",
  },
  {
    id: "seo",
    label: "SEO",
    description: "Meta tags, headers, and search visibility",
  },
  {
    id: "aeo",
    label: "GEO / AEO AI Readiness",
    description: "llms.txt, structured data, AI crawlers",
  },
];

export function buildScanPath(url: string, type: HomeScanType): string {
  const params = new URLSearchParams({
    url,
    type,
  });
  return `/scan?${params.toString()}`;
}

export async function signInWithGoogle(nextPath: string): Promise<void> {
  const supabase = createClient();

  sessionStorage.setItem("vibepatch_auth_next", nextPath);
  document.cookie = `vibepatch_auth_next=${encodeURIComponent(nextPath)}; path=/; max-age=600; SameSite=Lax${
    window.location.protocol === "https:" ? "; Secure" : ""
  }`;

  const redirectTo = `${window.location.origin}/auth/callback`;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error) {
    throw error;
  }
}

export async function signOut(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
  window.location.href = "/";
}

export async function getSession() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function getUser() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}
