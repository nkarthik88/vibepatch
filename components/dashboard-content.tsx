"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ExternalLink, GitPullRequest } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NewScanButton } from "@/components/new-scan-dialog";
import type { DashboardRepository, DashboardScan, DbPrFix } from "@/lib/db";

interface DashboardContentProps {
  repositories: DashboardRepository[];
  prFixes: DbPrFix[];
  scans: DashboardScan[];
}

export function DashboardContent({
  repositories,
  prFixes,
  scans,
}: DashboardContentProps) {
  const statusVariant = (s: string) => {
    if (s === "merged") return "success" as const;
    if (s === "open") return "default" as const;
    return "secondary" as const;
  };

  const scoreColor = (score: number) => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    return "text-red-600";
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="mt-1 text-muted">Monitor repositories and scan history.</p>
        </div>
        <NewScanButton />
      </div>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Connected repositories</h2>
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="p-4 font-medium">Repository</th>
                  <th className="p-4 font-medium">Visibility</th>
                  <th className="p-4 font-medium">Health</th>
                  <th className="p-4 font-medium">Last scan</th>
                  <th className="p-4 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {repositories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted">
                      No repositories connected yet.{" "}
                      <Link href="/onboarding" className="text-primary underline">
                        Connect GitHub
                      </Link>
                    </td>
                  </tr>
                ) : (
                  repositories.map((repo, i) => (
                    <motion.tr
                      key={repo.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.05 }}
                      className="border-b border-border last:border-0"
                    >
                      <td className="p-4 font-medium">{repo.fullName}</td>
                      <td className="p-4">
                        <Badge variant="secondary">
                          {repo.private ? "Private" : "Public"}
                        </Badge>
                      </td>
                      <td
                        className={`p-4 font-semibold ${scoreColor(repo.healthScore ?? 0)}`}
                      >
                        {repo.healthScore != null ? `${repo.healthScore}/100` : "—"}
                      </td>
                      <td className="p-4 text-muted">
                        {repo.lastScan
                          ? new Date(repo.lastScan).toLocaleDateString()
                          : "—"}
                      </td>
                      <td className="p-4">
                        <Button variant="ghost" size="sm" asChild>
                          <Link
                            href={`/config?url=${encodeURIComponent(`https://${repo.name}.vercel.app`)}`}
                          >
                            Scan
                          </Link>
                        </Button>
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">Recent scans</h2>
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="p-4 font-medium">URL</th>
                  <th className="p-4 font-medium">Type</th>
                  <th className="p-4 font-medium">Health</th>
                  <th className="p-4 font-medium">Leaks</th>
                  <th className="p-4 font-medium">Date</th>
                </tr>
              </thead>
              <tbody>
                {scans.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-muted">
                      No scans yet.{" "}
                      <button
                        type="button"
                        className="text-primary underline"
                        onClick={() => document.querySelector<HTMLButtonElement>('[data-new-scan]')?.click()}
                      >
                        Run your first scan
                      </button>
                    </td>
                  </tr>
                ) : (
                  scans.map((scan, i) => (
                    <motion.tr
                      key={scan.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: i * 0.05 }}
                      className="border-b border-border last:border-0"
                    >
                      <td className="max-w-[200px] truncate p-4 font-medium">
                        {scan.url}
                      </td>
                      <td className="p-4">
                        <Badge variant="secondary">{scan.scanType}</Badge>
                      </td>
                      <td
                        className={`p-4 font-semibold ${scoreColor(scan.healthScore)}`}
                      >
                        {scan.healthScore}/100
                      </td>
                      <td className="p-4 text-muted">{scan.leakCount}</td>
                      <td className="p-4 text-muted">
                        {new Date(scan.createdAt).toLocaleDateString()}
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      <section className="mb-10">
        <h2 className="mb-4 text-xl font-semibold">PR fix history</h2>
        <div className="space-y-3">
          {prFixes.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted">
                No fix PRs yet. Complete a scan and use Auto-Fix when it launches.
              </CardContent>
            </Card>
          ) : (
            prFixes.map((pr, i) => (
              <motion.div
                key={pr.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card>
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                        <GitPullRequest className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <p className="text-sm font-medium">{pr.title}</p>
                        <p className="text-xs text-muted">
                          {pr.repositories?.full_name ?? "—"} ·{" "}
                          {new Date(pr.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={statusVariant(pr.status)}>{pr.status}</Badge>
                      {pr.github_pr_url && (
                        <Button variant="ghost" size="icon" asChild>
                          <a
                            href={pr.github_pr_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
