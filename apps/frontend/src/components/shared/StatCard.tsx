import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

export type StatCardTone = "royal" | "navy" | "blue" | "amber" | "emerald" | "danger";

const TOP_BAR_STYLES: Record<StatCardTone, string> = {
  royal: "bg-[#1d4ed8]",
  navy: "bg-[#0f2b5c] dark:bg-sky-400",
  blue: "bg-primary/85",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
  danger: "bg-destructive",
};

const ICON_WRAP_STYLES: Record<StatCardTone, string> = {
  royal:
    "bg-blue-50 dark:bg-blue-950/60 border-blue-200/70 dark:border-blue-800/60 text-[#1d4ed8] dark:text-blue-400",
  navy:
    "bg-slate-100 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700 text-[#0f2b5c] dark:text-sky-300",
  blue:
    "bg-blue-50 dark:bg-blue-950/60 border-blue-200/70 dark:border-blue-800/60 text-primary",
  amber:
    "bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60 text-amber-600 dark:text-amber-400",
  emerald:
    "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400",
  danger: "bg-destructive/10 border-destructive/30 text-destructive",
};

interface StatCardProps {
  title: string;
  value: ReactNode;
  icon: ReactNode;
  tone?: StatCardTone;
  subtitle?: ReactNode;
  badge?: ReactNode;
  progressPercent?: number;
  secondaryProgressPercent?: number;
  secondaryProgressClassName?: string;
  /** `hero` renders the single most important figure on a navy surface. */
  emphasis?: "default" | "hero";
  className?: string;
}

/**
 * Reusable enterprise KPI StatCard with icon container, supporting metrics, and optional progress indicator.
 */
export function StatCard({
  title,
  value,
  icon,
  tone = "blue",
  subtitle,
  badge,
  progressPercent,
  secondaryProgressPercent,
  secondaryProgressClassName = "bg-emerald-500",
  emphasis = "default",
  className,
}: StatCardProps) {
  const isHero = emphasis === "hero";
  const clampedPrimary =
    progressPercent !== undefined ? Math.min(100, Math.max(0, progressPercent)) : undefined;
  const clampedSecondary =
    secondaryProgressPercent !== undefined
      ? Math.min(100 - (clampedPrimary ?? 0), Math.max(0, secondaryProgressPercent))
      : undefined;

  if (isHero) {
    return (
      <Card
        className={cn(
          "relative min-w-0 overflow-hidden border-[#0f2b5c] bg-[#0f2b5c] text-white shadow-sm",
          className,
        )}
      >
        <CardContent className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-100/85">
                {title}
              </p>
              <div className="text-xl sm:text-2xl font-bold tracking-tight font-mono tabular-nums text-white mt-1.5 truncate">
                {value}
              </div>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-amber-400">
              {icon}
            </div>
          </div>
          {(subtitle || badge) && (
            <div className="flex items-center justify-between gap-2 text-xs text-blue-100/85">
              <div className="min-w-0 truncate">{subtitle}</div>
              {badge && <div className="shrink-0">{badge}</div>}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card
      className={cn(
        "relative min-w-0 overflow-hidden bg-white dark:bg-card border-slate-200/90 dark:border-border shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-md hover:border-primary/35 transition-[border-color,box-shadow] duration-200",
        className,
      )}
    >
      <div className={cn("h-1 w-full", TOP_BAR_STYLES[tone])} aria-hidden="true" />
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {title}
            </p>
            <div className="text-xl sm:text-2xl font-bold tracking-tight font-mono tabular-nums text-slate-900 dark:text-foreground mt-1.5 truncate">
              {value}
            </div>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              ICON_WRAP_STYLES[tone],
            )}
          >
            {icon}
          </div>
        </div>

        {(subtitle || badge || clampedPrimary !== undefined) && (
          <div className="space-y-1.5">
            {(subtitle || badge) && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 truncate text-muted-foreground">{subtitle}</div>
                {badge && <div className="shrink-0">{badge}</div>}
              </div>
            )}

            {clampedPrimary !== undefined && (
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-muted overflow-hidden flex">
                <div
                  className={cn("h-full transition-[width] duration-300", TOP_BAR_STYLES[tone])}
                  style={{ width: `${clampedPrimary}%` }}
                />
                {clampedSecondary !== undefined && clampedSecondary > 0 && (
                  <div
                    className={cn("h-full transition-[width] duration-300", secondaryProgressClassName)}
                    style={{ width: `${clampedSecondary}%` }}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
