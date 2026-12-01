import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
}

/**
 * Geometric structural blueprint emblem for RAB Management System.
 */
export function BrandLogo({ className = "h-9 w-9" }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="12" fill="#0b2452" />
      <rect
        x="0.75"
        y="0.75"
        width="46.5"
        height="46.5"
        rx="11.25"
        stroke="#60a5fa"
        strokeOpacity="0.28"
        strokeWidth="1.5"
      />
      <path
        d="M10 36H38M14 36L24 12L34 36M18 27H30M24 12V36"
        stroke="#93c5fd"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 27L24 36L30 27"
        stroke="#3b82f6"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="12" r="2.4" fill="#f59e0b" />
      <circle cx="14" cy="36" r="1.9" fill="#ffffff" />
      <circle cx="34" cy="36" r="1.9" fill="#ffffff" />
      <circle cx="24" cy="27" r="1.75" fill="#f59e0b" />
    </svg>
  );
}
