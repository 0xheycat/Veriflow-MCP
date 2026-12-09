"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Github, ShieldAlert, BookOpen, ShieldCheck } from "lucide-react";
import { JobStats } from "@/components/verify/JobStats";
import { JobTimeline } from "@/components/verify/JobTimeline";
import { DurationTrends } from "@/components/verify/DurationTrends";
import { DurationHeatmap } from "@/components/verify/DurationHeatmap";
import { PerCommandStats } from "@/components/verify/PerCommandStats";
import { RepoStats } from "@/components/verify/RepoStats";
import { ConfigViewer } from "@/components/verify/ConfigViewer";
import { useKeyboardShortcuts } from "@/components/verify/KeyboardShortcuts";
import { CommandPalette, CommandPaletteButton } from "@/components/verify/CommandPalette";
import { CodeBlock } from "@/components/verify/CodeBlock";
import { motion } from "framer-motion";
import { HealthBadge } from "@/components/verify/HealthBadge";
import { TokenGate } from "@/components/verify/TokenGate";
import { ThemeToggle } from "@/components/verify/ThemeToggle";
import { NotificationsToggle } from "@/components/verify/NotificationsToggle";
import { SubmitForm } from "@/components/verify/SubmitForm";
import { fireCompletionNotifications } from "@/lib/verify/notifications";
import { JobsTable } from "@/components/verify/JobsTable";
import { AllowlistViewer } from "@/components/verify/AllowlistViewer";
import { JobDetail } from "@/components/verify/JobDetail";
import { SharedJobView } from "@/components/verify/SharedJobView";
import { getHealth, listJobs, getToken } from "@/lib/verify/client";
import type { HealthResponse, Job } from "@/lib/verify/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

function DashboardInner() {
  const router = useRouter();
  const params = useSearchParams();
  const jobId = params.get("job");
  const rerunId = params.get("rerun");
  const rerunFilter = params.get("filter");
  const shareToken = params.get("share");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [hasToken, setHasToken] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [favoritesFilterActive, setFavoritesFilterActive] = useState(false);

  useKeyboardShortcuts();

  useEffect(() => {
    const handler = () => {
      setPaletteOpen(true);
      window.dispatchEvent(new CustomEvent("purr-verify-open-command-palette-ack"));
    };
    window.addEventListener("purr-verify-open-command-palette", handler);
    return () => window.removeEventListener("purr-verify-open-command-palette", handler);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { active?: boolean } | undefined;
      if (detail && typeof detail.active === "boolean") {
        setFavoritesFilterActive(detail.active);
      }
    };
    window.addEventListener("purr-verify-favorites-filter-changed", handler);
    return () => window.removeEventListener("purr-verify-favorites-filter-changed", handler);
  }, []);

  const applyPreset = useCallback((commands: string[]) => {
    window.dispatchEvent(
      new CustomEvent("purr-verify-apply-preset", { detail: { commands } })
    );
    const form = document.querySelector('#ref')?.closest('form') ?? document.querySelector('#ref');
    if (form) {
      (form as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  const toggleFavoritesFilter = useCallback(() => {
    window.dispatchEvent(new CustomEvent("purr-verify-toggle-favorites-filter"));
  }, []);

  useEffect(() => {
    const sync = () => setHasToken(!!getToken());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [refreshKey]);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const h = await getHealth();
        if (alive) setHealth(h);
      } catch {
        /* ignore */
      }
    };
    tick();
    const iv = setInterval(tick, 10000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, []);

  const selectJob = useCallback(
    (id: string) => {
      router.push(`/?job=${id}`);
    },
    [router]
  );

  const back = useCallback(() => {
    router.push(`/`);
    setRefreshKey((k) => k + 1);
  }, [router]);

  const triggerRefresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setJobsLoading(true);
      try {
        const j = await listJobs(100);
        if (alive) setJobs(j);
      } catch {
        /* ignore */
      } finally {
        if (alive) setJobsLoading(false);
      }
    };
    load();
    return () => { alive = false; };
  }, [refreshKey]);

  useEffect(() => {
    const hasActive = jobs.some((j) => j.status === "running" || j.status === "queued");
    if (!hasActive) return;
    let alive = true;
    const load = async () => {
      try {
        const j = await listJobs(100);
        if (alive) {
          setJobs(j);
          fireCompletionNotifications(j);
        }
      } catch {
        /* ignore */
      }
    };
    const iv = setInterval(load, 3000);
    return () => { alive = false; clearInterval(iv); };
  }, [jobs]);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://verify.yourdomain.com";

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-card text-[#0A84FF] shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight tracking-tight">
                Veriflow <span className="text-[#0A84FF]">MCP</span>
              </h1>
              <p className="text-[11px] leading-tight text-muted-foreground">
                Verification &amp; Operator Runtime
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <CommandPaletteButton onClick={() => setPaletteOpen(true)} hasToken={hasToken} />
            <HealthBadge health={health} />
            <ThemeToggle />
            <NotificationsToggle />
            <TokenGate onTokenChanged={triggerRefresh} />
          </div>
        </div>
      </header>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        jobs={jobs}
        onRefresh={triggerRefresh}
        onApplyPreset={applyPreset}
        onToggleFavoritesFilter={toggleFavoritesFilter}
        favoritesFilterActive={favoritesFilterActive}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {shareToken ? (
          <SharedJobView
            token={shareToken}
            onBack={() => {
              router.push("/");
              setRefreshKey((k) => k + 1);
            }}
          />
        ) : jobId ? (
          <JobDetail jobId={jobId} onBack={back} />
        ) : (
          <div className="space-y-6">
            {health && !health.configured && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <div className="font-semibold">Server setup required</div>
                  <div className="mt-0.5 text-xs">
                    Set <code>VERIFY_TOKEN</code> in your <code>.env</code> before submitting jobs.
                  </div>
                </div>
              </div>
            )}

            {!hasToken && (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-card/70 p-4 text-sm text-foreground">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#0A84FF]" />
                <div>
                  <div className="font-semibold">Sign in to submit &amp; view jobs</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Click <strong>Set API token</strong> in the header and paste your{" "}
                    <code>VERIFY_TOKEN</code>.
                  </div>
                </div>
              </div>
            )}

            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              <JobStats jobs={jobs} />
            </motion.div>

            <JobTimeline jobs={jobs} />
            <DurationTrends jobs={jobs} />
            <DurationHeatmap jobs={jobs} />
            <PerCommandStats jobs={jobs} />
            <RepoStats jobs={jobs} />

            <div className="grid gap-6 lg:grid-cols-5">
              <div className="lg:col-span-2 rounded-xl border border-border/70">
                <Card className="border-0 shadow-none">
                  <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Github className="h-4 w-4 text-[#0A84FF]" />
                      New verification
                    </CardTitle>
                    <CardDescription>
                      Clone a branch fresh and run allowlisted commands.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <SubmitForm
                      allowedRepos={health?.allowedRepos || []}
                      allowAllRepos={health?.allowAllRepos}
                      onCreated={triggerRefresh}
                      rerunJobId={rerunId || undefined}
                      rerunFilter={rerunFilter || undefined}
                    />
                  </CardContent>
                </Card>
              </div>

              <div className="lg:col-span-3">
                <JobsTable jobs={jobs} onSelect={selectJob} refreshKey={refreshKey} onRefresh={triggerRefresh} loading={jobsLoading} />
              </div>
            </div>

            <div className="rounded-xl border border-border/70">
              <Card className="border-0 shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookOpen className="h-4 w-4 text-[#0A84FF]" />
                    API &amp; MCP reference
                  </CardTitle>
                  <CardDescription>
                    Agents connect directly to <code>{origin}/mcp</code>.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-2">
                    <RefBlock
                      title="REST endpoints"
                      items={[
                        ["GET /api/health", "public"],
                        ["POST /api/verify", "auth · async (202)"],
                        ["POST /api/verify?mode=sync", "auth · sync (200)"],
                        ["GET /api/verify/:jobId", "auth · full result"],
                        ["GET /api/verify/:jobId?format=markdown", "auth · PR comment"],
                        ["POST /api/verify/:jobId/cancel", "auth · cancel"],
                        ["POST /api/verify/:jobId/annotations", "auth · add note"],
                        ["POST /api/verify/:jobId/webhook/retry", "auth · re-fire webhook"],
                        ["POST /api/verify/:jobId/share", "auth · create share link"],
                        ["GET /api/verify/:jobId/share", "auth · list share links"],
                        ["DELETE /api/verify/:jobId/share", "auth · revoke all"],
                        ["GET /api/share/:token", "public · shared job view"],
                        ["GET /api/jobs", "auth · list recent"],
                        ["GET /api/smoke", "auth · diagnostics"],
                      ]}
                    />
                    <RefBlock
                      title="MCP JSON-RPC (POST /mcp)"
                      items={[
                        ["initialize", "handshake"],
                        ["tools/list", "list 47 tools"],
                        ["tools/call · create_verification_job", "verify:run"],
                        ["tools/call · get_verification_job", "verify:read"],
                        ["tools/call · list_verification_jobs", "verify:read"],
                        ["tools/call · cancel_verification_job", "verify:run"],
                        ["tools/call · create_share_link", "verify:share"],
                        ["tools/call · list_share_links", "verify:read"],
                        ["tools/call · revoke_share_links", "verify:share"],
                        ["tools/call · health_check", "verify:read"],
                      ]}
                    />
                  </div>
                  <CodeBlock
                    language="bash"
                    className="mt-4"
                    code={`# Async verification (returns 202 immediately)
curl -X POST ${origin}/api/verify \
  -H "Authorization: Bearer $VERIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"repo":"0xheycat/Purr-github-MCP","ref":"main","commands":["bun install","bun test"]}'

# MCP tools/call
curl -X POST ${origin}/mcp \
  -H "Authorization: Bearer $VERIFY_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"health_check","arguments":{}}}'`}
                  />
                </CardContent>
              </Card>
            </div>

            <AllowlistViewer />
            <ConfigViewer />

            <div className="flex flex-wrap items-center justify-center gap-4 py-2 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]">⌘+Enter</kbd>
                Focus form
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]">⌘+K</kbd>
                Command palette
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd>
                Back
              </span>
              <span className="flex items-center gap-1">
                <kbd className="rounded border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px]">?</kbd>
                Help
              </span>
            </div>
          </div>
        )}
      </main>

      <footer className="mt-auto border-t border-border/60 bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0A84FF]" />
            <span>Veriflow MCP</span>
            {health?.version && (
              <span className="rounded-full bg-[#0A84FF]/10 px-1.5 py-0 text-[10px] font-mono text-[#0A84FF]">
                v{health.version}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span>47 MCP tools</span>
            <span className="opacity-40">·</span>
            <span>OAuth 2.1 + Ed25519</span>
            <span className="opacity-40">·</span>
            <span>Redacted evidence</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function RefBlock({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 p-3 transition-colors hover:border-border">
      <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <span className="h-1.5 w-1.5 rounded-full bg-[#0A84FF]" />
        {title}
      </div>
      <ul className="space-y-1">
        {items.map(([k, v]) => (
          <li
            key={k}
            className="flex items-baseline justify-between gap-2 text-xs transition-colors hover:text-foreground"
          >
            <code className="font-mono text-foreground">{k}</code>
            {v && (
              <span className="rounded-full bg-muted/40 px-1.5 py-px text-[10px] text-muted-foreground">
                {v}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-muted-foreground">
          Loading…
        </div>
      }
    >
      <DashboardInner />
    </Suspense>
  );
}
