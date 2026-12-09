"use client";

import { useEffect, useState } from "react";
import { getHealth } from "@/lib/verify/client";
import type { HealthResponse } from "@/lib/verify/types";
import { cn } from "@/lib/utils";

interface HealthBadgeProps {
  health?: HealthResponse | null;
}

export function HealthBadge({ health: externalHealth }: HealthBadgeProps) {
  const [localHealth, setLocalHealth] = useState<HealthResponse | null>(null);
  const [err, setErr] = useState(false);

  const controlled = externalHealth !== undefined;

  useEffect(() => {
    if (controlled) return;
    let alive = true;
    const tick = async () => {
      try {
        const h = await getHealth();
        if (alive) {
          setLocalHealth(h);
          setErr(false);
        }
      } catch {
        if (alive) setErr(true);
      }
    };
    tick();
    const iv = setInterval(tick, 10000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [controlled]);

  const health = controlled ? externalHealth : localHealth;
  const ok = health?.status === "ok" && !err;
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
        ok
          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-400"
          : "border-rose-500/25 bg-rose-500/10 text-rose-400"
      )}
      title={health ? `active=${health.activeJobs} queued=${health.queuedJobs} total=${health.totalJobs}` : "unreachable"}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          ok ? "bg-emerald-400" : "bg-rose-400"
        )}
      />
      <span>{ok ? "Online" : "Offline"}</span>
      {health && (
        <span className="text-muted-foreground">
          {health.activeJobs} active · {health.queuedJobs} queued
        </span>
      )}
    </div>
  );
}
