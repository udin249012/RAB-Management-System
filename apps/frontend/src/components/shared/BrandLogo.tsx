import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
}

/**
 * Brand emblem for RAB Management System.
 */
export function BrandLogo({ className = "h-9 w-9" }: BrandLogoProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white border border-slate-200/85",
        className
      )}
    >
      <img
        src="/logo.png"
        alt="Logo RAB Management System"
        className="h-full w-full object-contain"
      />
    </span>
  );
}
