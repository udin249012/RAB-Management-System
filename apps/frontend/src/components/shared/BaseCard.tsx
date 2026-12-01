import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface BaseCardProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  headerClassName?: string;
  contentClassName?: string;
}

/**
 * Reusable clean white enterprise surface card with optional structured header.
 */
export function BaseCard({
  title,
  description,
  action,
  children,
  className,
  headerClassName,
  contentClassName,
}: BaseCardProps) {
  const hasHeader = Boolean(title || description || action);

  return (
    <Card className={cn("min-w-0 overflow-hidden", className)}>
      {hasHeader && (
        <CardHeader
          className={cn(
            "flex flex-col gap-2 border-b border-slate-200/70 dark:border-border/60 pb-4 sm:flex-row sm:items-start sm:justify-between",
            headerClassName,
          )}
        >
          <div className="min-w-0 space-y-1">
            {title && <CardTitle className="text-base">{title}</CardTitle>}
            {description && <CardDescription>{description}</CardDescription>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </CardHeader>
      )}
      <CardContent className={cn(hasHeader ? "pt-5" : "pt-5 sm:pt-6", contentClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}
