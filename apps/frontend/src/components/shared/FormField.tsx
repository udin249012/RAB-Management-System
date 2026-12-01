import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: ReactNode;
  error?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Standardized accessible form field wrapper with label, required asterisk, hint, and error state.
 */
export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  action,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn("space-y-1.5 min-w-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor={htmlFor}
          className="text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          {label}
          {required && <span className="text-destructive ml-0.5">*</span>}
        </Label>
        {action}
      </div>
      {children}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : (
        hint && <p className="text-[11px] text-muted-foreground leading-snug">{hint}</p>
      )}
    </div>
  );
}
