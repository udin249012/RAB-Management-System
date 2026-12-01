import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Badge, type BadgeProps } from "@/components/ui/badge";

interface StatusBadgeProps {
  children: ReactNode;
  variant?: BadgeProps["variant"];
  dot?: boolean;
  className?: string;
}

const DOT_COLOR: Record<NonNullable<BadgeProps["variant"]>, string> = {
  default: "bg-white/90",
  secondary: "bg-slate-500",
  accent: "bg-amber-900",
  destructive: "bg-white/90",
  outline: "bg-emerald-500",
};

/**
 * Consistent status badge component with optional semantic indicator dot.
 */
export function StatusBadge({
  children,
  variant = "default",
  dot = false,
  className,
}: StatusBadgeProps) {
  return (
    <Badge variant={variant} className={cn("gap-1.5 whitespace-nowrap", className)}>
      {dot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", DOT_COLOR[variant ?? "default"])}
          aria-hidden="true"
        />
      )}
      {children}
    </Badge>
  );
}
