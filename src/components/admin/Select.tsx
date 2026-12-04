"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";

// group: a heading shown above the first option of each group (options of a group come together).
export type SelectOption = { value: string; label: string; hint?: string; group?: string };

// A styled dropdown in place of the browser's native <select>: a button that opens a list.
// Works with the keyboard (arrows, Home/End, Enter/Space, Escape) and, with `name`, inside
// ordinary forms through a hidden input.
export default function Select({
  options,
  value,
  defaultValue,
  onChange,
  name,
  label,
  disabled = false,
  loading = false,
  className = "",
}: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  label: string; // accessible name
  disabled?: boolean;
  loading?: boolean;
  className?: string;
}) {
  const [own, setOwn] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? own;
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<React.CSSProperties>({});
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === current));
  const selected = options[selectedIndex];

  // Close when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    // The list is placed on the screen (fixed), so it closes when the page scrolls or resizes.
    const onMove = (event: Event) => {
      if (!list.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (open) list.current?.querySelectorAll('[role="option"]')[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const choose = (index: number) => {
    const option = options[index];
    if (!option) return;
    setOwn(option.value);
    setOpen(false);
    if (option.value !== current) onChange?.(option.value);
  };

  // Positioned against the screen rather than the parent, so a card that hides overflowing
  // content cannot cut it off; opens upwards when there is more room above.
  const openList = () => {
    const box = root.current?.getBoundingClientRect();
    if (box) {
      const below = window.innerHeight - box.bottom - 12;
      const above = box.top - 12;
      const up = below < 240 && above > below;
      // A button on the right half of the screen opens its list towards the left.
      const fromRight = box.left > window.innerWidth / 2;
      setPlace({
        ...(fromRight ? { right: window.innerWidth - box.right } : { left: box.left }),
        minWidth: box.width,
        width: "max-content",
        maxWidth: (fromRight ? box.right : window.innerWidth - box.left) - 8,
        maxHeight: Math.min(288, up ? above : below),
        ...(up ? { bottom: window.innerHeight - box.top + 6 } : { top: box.bottom + 6 }),
      });
    }
    setActive(selectedIndex);
    setOpen(true);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    const last = options.length - 1;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((i) => Math.min(last, i + 1)),
      ArrowUp: () => setActive((i) => Math.max(0, i - 1)),
      Home: () => setActive(0),
      End: () => setActive(last),
      Enter: () => choose(active),
      " ": () => choose(active),
      Escape: () => setOpen(false),
      Tab: () => setOpen(false),
    };
    const move = moves[event.key];
    if (!move) return;
    if (event.key !== "Tab") event.preventDefault();
    move();
  };

  return (
    <div ref={root} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={current} />}
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-busy={loading}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-ink ring-1 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-70 ${
          open ? "ring-2 ring-ink" : "ring-line hover:ring-ink/30"
        }`}
      >
        <span className="min-w-0 truncate">{selected?.label ?? ""}</span>
        {loading ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-brand" />
        ) : (
          <ChevronDown className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        )}
      </button>

      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          style={place}
          className="fixed z-50 overflow-auto rounded-xl bg-white p-1.5 shadow-xl shadow-ink/15 ring-1 ring-ink/10"
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex;
            const heading = option.group && option.group !== options[index - 1]?.group;
            return [
              heading && (
                <li
                  key={`group-${option.group}`}
                  role="presentation"
                  className="px-3 pb-1 pt-3 text-[11px] font-extrabold uppercase tracking-wider text-muted first:pt-1.5"
                >
                  {option.group}
                </li>
              ),
              <li
                key={option.value}
                id={`${id}-${index}`}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActive(index)}
                onClick={() => choose(index)}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg px-3 py-2 text-sm ${
                  index === active ? "bg-surface" : ""
                } ${isSelected ? "font-bold text-ink" : "text-ink/85"}`}
              >
                <Check className={`mt-0.5 size-4 shrink-0 text-brand ${isSelected ? "" : "invisible"}`} />
                <span className="min-w-0">
                  {option.label}
                  {option.hint && <span className="block text-xs font-normal text-muted">{option.hint}</span>}
                </span>
              </li>,
            ];
          })}
        </ul>
      )}
    </div>
  );
}
