"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Bot, Check, Link2, Search, Shield, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { SCAN_OPTIONS } from "@/lib/constants";
import type { ScanType } from "@/lib/types";
import { cn } from "@/lib/utils";

const iconMap = {
  Shield,
  Bot,
  Search,
  Zap,
};

function normalizeUrl(raw: string) {
  let normalized = raw.trim();
  if (!normalized.startsWith("http")) {
    normalized = `https://${normalized}`;
  }
  return normalized;
}

function ConfigContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlParam = searchParams.get("url") || "";
  const [urlInput, setUrlInput] = useState(urlParam);
  const [selected, setSelected] = useState<ScanType>("full");
  const [loading, setLoading] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const resolvedUrl = urlParam || urlInput.trim();

  const handleStartScan = async () => {
    if (!resolvedUrl) {
      setUrlError("Enter a website URL to scan");
      return;
    }

    let normalized: string;
    try {
      normalized = normalizeUrl(resolvedUrl);
      new URL(normalized);
    } catch {
      setUrlError("Enter a valid URL (e.g. https://your-app.com)");
      return;
    }

    setUrlError(null);
    setLoading(true);
    router.push(`/scan?url=${encodeURIComponent(normalized)}&type=${selected}`);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-bold">Configure your scan</h1>
        <p className="mt-2 text-muted">
          {urlParam
            ? `Choose what to audit for ${urlParam}.`
            : "Enter your live site URL, then choose an audit type."}
        </p>
      </div>

      {!urlParam && (
        <div className="mb-10 rounded-2xl border border-primary/20 bg-primary/5 p-6">
          <label htmlFor="scan-url" className="mb-2 block text-sm font-semibold">
            Website URL
          </label>
          <div className="relative">
            <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              id="scan-url"
              type="text"
              placeholder="https://your-app.com"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                setUrlError(null);
              }}
              className="pl-9 font-mono text-sm"
              required
            />
          </div>
          {urlError && <p className="mt-2 text-sm text-red-600">{urlError}</p>}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {SCAN_OPTIONS.map((option, i) => {
          const Icon = iconMap[option.icon as keyof typeof iconMap];
          const isSelected = selected === option.id;

          return (
            <motion.div
              key={option.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            >
              <Card
                className={cn(
                  "cursor-pointer transition-all hover:shadow-md",
                  isSelected && "border-primary ring-2 ring-primary/20",
                  option.recommended && !isSelected && "border-primary/30"
                )}
                onClick={() => setSelected(option.id)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex items-center gap-2">
                      {option.recommended && (
                        <Badge variant="default">Recommended</Badge>
                      )}
                      {isSelected && (
                        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-white">
                          <Check className="h-3.5 w-3.5" />
                        </div>
                      )}
                    </div>
                  </div>
                  <CardTitle className="mt-3">{option.title}</CardTitle>
                  <CardDescription>{option.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <span className="text-xs text-muted">Est. {option.duration}</span>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
        <Button
          size="lg"
          onClick={handleStartScan}
          disabled={loading || (!urlParam && !urlInput.trim())}
        >
          {loading ? "Starting scan..." : "Run scan"}
        </Button>
        <Button variant="outline" size="lg" onClick={() => router.push("/")}>
          {urlParam ? "Change URL" : "Back to home"}
        </Button>
      </div>
    </div>
  );
}

export default function ConfigPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-muted">Loading...</div>}>
      <ConfigContent />
    </Suspense>
  );
}
