import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ModalHeaderProps {
  title: string;
  description?: string;
  onClose?: () => void;
  titleId?: string;
  className?: string;
}

export function ModalHeader({
  title,
  description,
  onClose,
  titleId = "modal-title",
  className,
}: ModalHeaderProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-start justify-between gap-4 border-b border-slate-200/80 dark:border-border/70 bg-white dark:bg-card px-5 sm:px-6 py-4",
        className,
      )}
    >
      <div className="min-w-0">
        <h2
          id={titleId}
          className="text-base sm:text-lg font-semibold leading-snug tracking-tight text-slate-900 dark:text-foreground"
        >
          {title}
        </h2>
        {description && (
          <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog"
          className="rounded-xl p-1.5 text-muted-foreground hover:bg-slate-100 dark:hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 transition-colors"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </div>
  );
}

interface ModalFooterProps {
  children: ReactNode;
  hint?: ReactNode;
  className?: string;
}

export function ModalFooter({ children, hint, className }: ModalFooterProps) {
  return (
    <div
      className={cn(
        "shrink-0 border-t border-slate-200/80 dark:border-border/70 bg-white dark:bg-card px-5 sm:px-6 py-3.5",
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : <span />}
        <div className="flex items-center justify-end gap-2">{children}</div>
      </div>
    </div>
  );
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClassName?: string;
  className?: string;
  bodyClassName?: string;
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
  bodyClassName,
}: ModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Focus initial form control for keyboard accessibility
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
        const firstField =
          focusables.find((el) => el.getAttribute("aria-label") !== "Tutup dialog") ??
          focusables[0];
        firstField?.focus();
      } else {
        modalRef.current.focus();
      }
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCloseRef.current();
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
  }, [open]);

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
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Enterprise Modular Dialog Frame */}
      <div
        className={cn(
          "relative z-10 w-full flex flex-col rounded-2xl border border-slate-200/90 dark:border-border bg-white dark:bg-card text-card-foreground shadow-[0_24px_60px_-15px_rgba(11,36,82,0.28)] dark:shadow-[0_24px_60px_-15px_rgba(0,0,0,0.7)] overflow-hidden max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3.5rem)]",
          maxWidthClassName,
          className,
        )}
      >
        <ModalHeader title={title} description={description} onClose={onClose} />

        <div
          className={cn(
            "flex-1 min-h-0 overflow-y-auto bg-slate-50/90 dark:bg-background/60 px-5 sm:px-6 py-5 overscroll-contain",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer && (
          <div className="shrink-0 border-t border-slate-200/80 dark:border-border/70 bg-white dark:bg-card px-5 sm:px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
