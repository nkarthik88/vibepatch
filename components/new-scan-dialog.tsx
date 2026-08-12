"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Link2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface NewScanDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function normalizeUrl(raw: string) {
  let normalized = raw.trim();
  if (!normalized.startsWith("http")) {
    normalized = `https://${normalized}`;
  }
  return normalized;
}

export function NewScanDialog({ open, onOpenChange }: NewScanDialogProps) {
  const router = useRouter();
  const [url, setUrl] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    const normalized = normalizeUrl(url);
    onOpenChange(false);
    setUrl("");
    router.push(`/config?url=${encodeURIComponent(normalized)}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Start a new scan</DialogTitle>
          <DialogDescription>
            Enter the live URL you want to audit. You&apos;ll choose Security, SEO, AEO, or
            Full All-in-One on the next screen.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <Link2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              type="text"
              placeholder="https://your-app.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="pl-9 font-mono text-sm"
              required
              autoFocus
            />
          </div>
          <Button type="submit" className="w-full">
            <Plus className="h-4 w-4" />
            Continue to scan setup
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function NewScanButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button data-new-scan onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" />
        New scan
      </Button>
      <NewScanDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
