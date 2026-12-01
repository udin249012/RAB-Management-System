import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionCardProps {
  badge?: string;
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Modular section card used inside forms, modals, and detail panels.
 */
export function SectionCard({
  badge,
  icon,
  title,
  subtitle,
  action,
  children,
  className,
}: SectionCardProps) {
  return (
    <section
      className={cn(
        "rounded-xl border border-slate-200/85 dark:border-border/80 bg-white dark:bg-card p-4 sm:p-5 space-y-4 shadow-xs",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 dark:border-border/60 pb-3">
        <div className="flex items-start gap-3 min-w-0">
          {(badge || icon) && (
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 dark:bg-blue-950/60 text-xs font-bold text-[#1d4ed8] dark:text-blue-300 border border-blue-200/70 dark:border-blue-800/60">
              {badge ?? icon}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-foreground">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {children}
    </section>
  );
}
