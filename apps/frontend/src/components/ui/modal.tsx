import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LiquidGlass } from "@/components/ui/glass-sidebar-utils/liquid-glass";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
  className?: string;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  maxWidthClassName = "max-w-xl",
  className,
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Focus initial form element for keyboard accessibility
    const frame = requestAnimationFrame(() => {
      if (!modalRef.current) return;
      const focusables = Array.from(
        modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter(
        (el) =>
          el.getAttribute("aria-hidden") !== "true" &&
          !el.closest('[aria-hidden="true"]') &&
          el.offsetParent !== null,
      );
      if (focusables.length > 0) {
        // Prefer first form control over the modal close button
        const firstField =
          focusables.find((el) => el.getAttribute("aria-label") !== "Tutup dialog") ??
          focusables[0];
        firstField?.focus();
      } else {
        modalRef.current.focus();
      }
    });

    // Keyboard handlers: Escape to close and Tab key focus trap
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }

      if (e.key === "Tab" && modalRef.current) {
        const focusables = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter(
          (el) =>
            el.getAttribute("aria-hidden") !== "true" &&
            !el.closest('[aria-hidden="true"]') &&
            el.offsetParent !== null,
        );

        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (!first || !last) return;

        if (e.shiftKey) {
          if (document.activeElement === first) {
            last.focus();
            e.preventDefault();
          }
        } else {
          if (document.activeElement === last) {
            first.focus();
            e.preventDefault();
          }
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={modalRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 md:p-6 overflow-hidden !m-0"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      tabIndex={-1}
    >
      {/* Backdrop overlay dismiss */}
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <LiquidGlass
        variant="frosted"
        className={cn(
          "relative z-10 w-full flex flex-col rounded-2xl sm:rounded-[26px] text-[var(--glass-foreground)] shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3.5rem)]",
          maxWidthClassName,
          className,
        )}
      >
        {/* Pinned Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border/40 px-5 sm:px-6 py-4 bg-inherit">
          <div>
            <h2 id="modal-title" className="text-lg font-semibold leading-tight">
              {title}
            </h2>
            {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-xl p-1.5 text-muted-foreground hover:bg-[var(--glass-highlight-hover)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 py-5 overscroll-contain">
          {children}
        </div>

        {/* Optional Pinned Footer */}
        {footer && (
          <div className="shrink-0 border-t border-border/40 px-5 sm:px-6 py-3.5 bg-inherit">
            {footer}
          </div>
        )}
      </LiquidGlass>
    </div>,
    document.body,
  );
}
