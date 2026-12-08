import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

interface ParsedOption {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return "";
}

function parseOptionsFromChildren(
  children: React.ReactNode,
  currentGroup?: string,
): ParsedOption[] {
  const result: ParsedOption[] = [];

  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;

    if (child.type === React.Fragment) {
      const fragProps = child.props as { children?: React.ReactNode };
      result.push(...parseOptionsFromChildren(fragProps.children, currentGroup));
      return;
    }

    if (child.type === "optgroup") {
      const groupProps = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement>;
      result.push(...parseOptionsFromChildren(groupProps.children, groupProps.label));
      return;
    }

    if (child.type === "option") {
      const optProps = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const label = extractNodeText(optProps.children).trim();
      const value = optProps.value !== undefined ? String(optProps.value) : label;
      result.push({
        value,
        label,
        disabled: Boolean(optProps.disabled),
        group: currentGroup,
      });
    }
  });

  return result;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      children,
      value,
      defaultValue,
      onChange,
      onBlur,
      disabled,
      name,
      id,
      required,
      "aria-label": ariaLabel,
      "aria-invalid": ariaInvalid,
      ...rest
    },
    forwardedRef,
  ) => {
    const isControlled = value !== undefined;
    const options = React.useMemo(() => parseOptionsFromChildren(children), [children]);

    const [uncontrolledValue, setUncontrolledValue] = React.useState<string>(() => {
      if (defaultValue !== undefined) return String(defaultValue);
      return options[0]?.value ?? "";
    });

    const selectedValue = isControlled ? String(value ?? "") : uncontrolledValue;

    const [open, setOpen] = React.useState(false);
    const [searchQuery, setSearchQuery] = React.useState("");
    const [highlightedIndex, setHighlightedIndex] = React.useState<number>(-1);

    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const menuRef = React.useRef<HTMLDivElement>(null);
    const searchInputRef = React.useRef<HTMLInputElement>(null);
    const hiddenSelectRef = React.useRef<HTMLSelectElement | null>(null);
    const refProxyRef = React.useRef<HTMLSelectElement | null>(null);
    const uncontrolledValueRef = React.useRef(uncontrolledValue);
    uncontrolledValueRef.current = uncontrolledValue;
    const isAttachingRef = React.useRef(false);
    const listboxId = React.useId();

    const setMergedRef = React.useCallback(
      (node: HTMLSelectElement | null) => {
        hiddenSelectRef.current = node;

        if (!node) {
          refProxyRef.current = null;
          if (typeof forwardedRef === "function") {
            forwardedRef(null);
          } else if (forwardedRef) {
            forwardedRef.current = null;
          }
          return;
        }

        const proxy = new Proxy(node, {
          get(target, prop) {
            if (prop === "focus") {
              return (options?: FocusOptions) => triggerRef.current?.focus(options);
            }
            const val = Reflect.get(target, prop);
            return typeof val === "function" ? val.bind(target) : val;
          },
          set(target, prop, nextVal) {
            if (prop === "value") {
              const strVal = String(nextVal ?? "");
              target.value = strVal;
              if (!isControlled && !isAttachingRef.current && uncontrolledValueRef.current !== strVal) {
                uncontrolledValueRef.current = strVal;
                setUncontrolledValue(strVal);
              }
              return true;
            }
            return Reflect.set(target, prop, nextVal);
          },
        });

        refProxyRef.current = proxy;
        isAttachingRef.current = true;
        try {
          if (typeof forwardedRef === "function") {
            forwardedRef(proxy);
          } else if (forwardedRef) {
            forwardedRef.current = proxy;
          }
        } finally {
          isAttachingRef.current = false;
        }
      },
      [forwardedRef, isControlled],
    );

    React.useLayoutEffect(() => {
      const el = hiddenSelectRef.current;
      if (!el || isControlled) return;
      if (el.value !== uncontrolledValue) {
        uncontrolledValueRef.current = el.value;
        setUncontrolledValue(el.value);
      }
    });

    const selectedOption = React.useMemo(
      () => options.find((opt) => opt.value === selectedValue),
      [options, selectedValue],
    );

    const showSearch = options.length > 8;

    const filteredOptions = React.useMemo(() => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return options;
      return options.filter(
        (opt) =>
          opt.label.toLowerCase().includes(q) ||
          opt.value.toLowerCase().includes(q) ||
          (opt.group?.toLowerCase().includes(q) ?? false),
      );
    }, [options, searchQuery]);

    const syncMenuPosition = React.useCallback((): boolean => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return false;

      const rect = trigger.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const viewportWidth = window.innerWidth;

      // Close menu if trigger scrolled out of the visible viewport so it never floats detached
      if (rect.bottom < 0 || rect.top > viewportHeight) {
        return false;
      }

      const spaceBelow = Math.max(0, viewportHeight - rect.bottom - 12);
      const spaceAbove = Math.max(0, rect.top - 12);
      const estimatedHeight = Math.min(
        310,
        Math.max(120, options.length * 38 + (showSearch ? 48 : 16)),
      );
      const openUpward = spaceBelow < Math.min(220, estimatedHeight) && spaceAbove > spaceBelow;

      const maxMenuWidth = Math.max(rect.width, Math.min(360, viewportWidth - 24));
      const clampedLeft = Math.min(
        Math.max(12, rect.left),
        Math.max(12, viewportWidth - rect.width - 12),
      );

      menu.style.position = "fixed";
      menu.style.left = `${clampedLeft}px`;
      menu.style.minWidth = `${rect.width}px`;
      menu.style.maxWidth = `${maxMenuWidth}px`;
      if (openUpward) {
        menu.style.top = "";
        menu.style.bottom = `${viewportHeight - rect.top + 6}px`;
        menu.style.maxHeight = `${Math.max(120, Math.min(320, spaceAbove))}px`;
      } else {
        menu.style.bottom = "";
        menu.style.top = `${rect.bottom + 6}px`;
        menu.style.maxHeight = `${Math.max(120, Math.min(320, spaceBelow))}px`;
      }
      menu.style.visibility = "visible";
      return true;
    }, [options.length, showSearch]);

    React.useLayoutEffect(() => {
      if (!open) return;
      syncMenuPosition();
    }, [open, syncMenuPosition]);

    React.useEffect(() => {
      if (!open) return;

      const idx = options.findIndex((o) => o.value === selectedValue && !o.disabled);
      setHighlightedIndex(idx >= 0 ? idx : 0);

      const frame = requestAnimationFrame(() => {
        if (showSearch) {
          searchInputRef.current?.focus({ preventScroll: true });
        }
      });

      const handleOutsideMouseDown = (event: MouseEvent) => {
        const target = event.target as Node | null;
        if (
          target &&
          !triggerRef.current?.contains(target) &&
          !menuRef.current?.contains(target)
        ) {
          setOpen(false);
          setSearchQuery("");
        }
      };

      const handleCaptureKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          setSearchQuery("");
          triggerRef.current?.focus({ preventScroll: true });
        }
      };

      const handleScrollOrResize = (event: Event) => {
        if (
          event.type === "scroll" &&
          event.target instanceof Node &&
          menuRef.current?.contains(event.target)
        ) {
          return;
        }
        const stillVisible = syncMenuPosition();
        if (!stillVisible) {
          setOpen(false);
          setSearchQuery("");
        }
      };

      document.addEventListener("mousedown", handleOutsideMouseDown);
      window.addEventListener("keydown", handleCaptureKeyDown, true);
      window.addEventListener("resize", handleScrollOrResize);
      window.addEventListener("scroll", handleScrollOrResize, true);

      return () => {
        cancelAnimationFrame(frame);
        document.removeEventListener("mousedown", handleOutsideMouseDown);
        window.removeEventListener("keydown", handleCaptureKeyDown, true);
        window.removeEventListener("resize", handleScrollOrResize);
        window.removeEventListener("scroll", handleScrollOrResize, true);
      };
    }, [open, options, selectedValue, showSearch, syncMenuPosition]);

    const commitSelection = React.useCallback(
      (nextValue: string) => {
        const el = hiddenSelectRef.current;
        if (el) {
          el.value = nextValue;

          if (!isControlled) {
            uncontrolledValueRef.current = nextValue;
            setUncontrolledValue(nextValue);
          }

          const eventTarget = refProxyRef.current ?? el;

          if (onChange) {
            const syntheticEvent = {
              target: eventTarget,
              currentTarget: eventTarget,
              type: "change",
              bubbles: true,
            } as unknown as React.ChangeEvent<HTMLSelectElement>;
            onChange(syntheticEvent);
          }

          if (onBlur) {
            const blurEvent = {
              target: eventTarget,
              currentTarget: eventTarget,
              type: "blur",
            } as unknown as React.FocusEvent<HTMLSelectElement>;
            onBlur(blurEvent);
          }
        }

        setOpen(false);
        setSearchQuery("");
        triggerRef.current?.focus({ preventScroll: true });
      },
      [isControlled, onBlur, onChange],
    );

    const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;

      if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
        if (!open) {
          event.preventDefault();
          setOpen(true);
          return;
        }
      }

      if (!open) return;

      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightedIndex((prev) => Math.min(filteredOptions.length - 1, prev + 1));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightedIndex((prev) => Math.max(0, prev - 1));
      } else if (event.key === "Enter") {
        event.preventDefault();
        const opt = filteredOptions[highlightedIndex];
        if (opt && !opt.disabled) {
          commitSelection(opt.value);
        }
      }
    };

    const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setHighlightedIndex((prev) =>
          filteredOptions.length === 0 ? -1 : (prev + 1) % filteredOptions.length,
        );
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setHighlightedIndex((prev) =>
          filteredOptions.length === 0
            ? -1
            : (prev - 1 + filteredOptions.length) % filteredOptions.length,
        );
      } else if (event.key === "Enter") {
        const opt = filteredOptions[highlightedIndex];
        if (opt && !opt.disabled) {
          event.preventDefault();
          commitSelection(opt.value);
        }
      }
    };

    const displayLabel = selectedOption?.label || options[0]?.label || "Pilih opsi";
    const isPlaceholder =
      selectedValue === "" && displayLabel.toLowerCase().startsWith("pilih");

    return (
      <div className="relative w-full">
        {/* Synced hidden native select for form submission & react-hook-form ref */}
        <select
          ref={setMergedRef}
          name={name}
          required={required}
          disabled={disabled}
          aria-hidden="true"
          tabIndex={-1}
          value={isControlled ? selectedValue : undefined}
          defaultValue={!isControlled ? selectedValue : undefined}
          onChange={onChange ?? (() => {})}
          className="sr-only pointer-events-none"
          {...rest}
        >
          {children}
        </select>

        <button
          ref={triggerRef}
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls={open ? listboxId : undefined}
          aria-label={ariaLabel}
          aria-invalid={ariaInvalid}
          disabled={disabled}
          data-select-open={open ? "true" : "false"}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm transition-all duration-150",
            "hover:border-primary/45 hover:bg-muted/20",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-primary",
            open && "border-primary ring-2 ring-ring/25 bg-background",
            disabled && "cursor-not-allowed opacity-50 hover:border-input hover:bg-background",
            className,
          )}
        >
          <span
            className={cn(
              "truncate",
              isPlaceholder ? "text-muted-foreground" : "text-foreground",
            )}
          >
            {displayLabel}
          </span>
          <ChevronDown
            className={cn(
              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
              open && "rotate-180 text-primary",
            )}
          />
        </button>

        {open &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              ref={menuRef}
              style={{ visibility: "hidden" }}
              onKeyDown={handleListKeyDown}
              className="fixed z-[70] flex flex-col overflow-hidden rounded-xl border border-border/90 bg-card text-card-foreground shadow-[0_14px_38px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_14px_38px_-10px_rgba(0,0,0,0.65)] ring-1 ring-black/5 dark:ring-white/10"
            >
              {showSearch && (
                <div className="flex items-center gap-2 border-b border-border/60 bg-muted/25 px-3 py-2 shrink-0">
                  <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    name={`${listboxId}-search`}
                    aria-label="Cari pilihan dropdown"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setHighlightedIndex(0);
                    }}
                    placeholder="Cari pilihan..."
                    className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                </div>
              )}

              <div
                id={listboxId}
                role="listbox"
                className="flex-1 min-h-0 overflow-y-auto p-1.5 space-y-0.5 overscroll-contain"
              >
                {filteredOptions.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    Tidak ada pilihan yang cocok
                  </p>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const isSelected = opt.value === selectedValue;
                    const isHighlighted = idx === highlightedIndex;
                    const isEmptyOpt = opt.value === "";

                    return (
                      <button
                        key={`${opt.value}-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={opt.disabled}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onClick={() => !opt.disabled && commitSelection(opt.value)}
                        className={cn(
                          "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                          isSelected
                            ? "bg-primary/10 text-primary font-medium"
                            : isHighlighted
                              ? "bg-secondary text-foreground"
                              : isEmptyOpt
                                ? "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                                : "text-foreground hover:bg-secondary/80",
                          opt.disabled && "cursor-not-allowed opacity-45",
                        )}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>,
            document.body,
          )}
      </div>
    );
  },
);
Select.displayName = "Select";
