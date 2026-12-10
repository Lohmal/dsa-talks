"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";

// group: a heading shown above the first option of each group (options of a group come together).
// dim: shown faded (e.g. a box a superadmin chose not to see), still choosable.
export type SelectOption = { value: string; label: string; hint?: string; group?: string; dim?: boolean };

const foldTr = (text: string) => text.toLocaleLowerCase("tr");

// A styled dropdown in place of the browser's native <select>: a button that opens a list.
// Works with the keyboard (arrows, Home/End, Enter/Space, Escape) and, with `name`, inside
// ordinary forms through a hidden input. Set `searchable` for long lists.
export default function Select({
  options,
  value,
  defaultValue,
  onChange,
  name,
  label,
  disabled = false,
  loading = false,
  searchable = false,
  searchPlaceholder = "Ara…",
  className = "",
  icon,
}: {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  label: string; // accessible name
  disabled?: boolean;
  loading?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  className?: string;
  icon?: React.ReactNode; // shows only this icon as the button (folded sidebar); the list is the same
}) {
  const [own, setOwn] = useState(defaultValue ?? options[0]?.value ?? "");
  const current = value ?? own;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<React.CSSProperties>({});
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const id = useId();

  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === current));
  const selected = options[selectedIndex];

  const visibleOptions = useMemo(() => {
    const q = foldTr(query.trim());
    if (!searchable || !q) return options;
    return options.filter((o) => {
      const hay = foldTr([o.label, o.hint, o.group].filter(Boolean).join(" "));
      return hay.includes(q);
    });
  }, [options, query, searchable]);

  // Close when clicking anywhere else.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node) && !popover.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    // The list is placed on the screen (fixed), so it closes when the page scrolls or resizes;
    // not while typing in its search box: a phone's keyboard opening resizes and scrolls the page.
    const onMove = (event: Event) => {
      if (popover.current?.contains(event.target as Node) || popover.current?.contains(document.activeElement)) return;
      setOpen(false);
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

  // Focus search input when opening a searchable dropdown; not on touch screens, where it would
  // pop the keyboard up over the list (tapping the search box still does).
  useEffect(() => {
    if (open && searchable && !window.matchMedia("(pointer: coarse)").matches) searchInput.current?.focus();
  }, [open, searchable]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (open) list.current?.querySelectorAll('[role="option"]')[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const choose = (index: number) => {
    const option = visibleOptions[index];
    if (!option) return;
    setOwn(option.value);
    setOpen(false);
    setQuery("");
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
        maxHeight: Math.min(searchable ? 340 : 288, up ? above : below),
        ...(up ? { bottom: window.innerHeight - box.top + 6 } : { top: box.bottom + 6 }),
      });
    }
    setQuery("");
    setActive(selectedIndex);
    setOpen(true);
  };

  const handleListKey = (event: React.KeyboardEvent, inSearch = false) => {
    const last = Math.max(0, visibleOptions.length - 1);
    const moves: Record<string, () => void> = {
      ArrowDown: () => setActive((i) => Math.min(last, i + 1)),
      ArrowUp: () => setActive((i) => Math.max(0, i - 1)),
      ...(!inSearch && {
        Home: () => setActive(0),
        End: () => setActive(last),
        " ": () => choose(active),
      }),
      Enter: () => choose(active),
      Escape: () => setOpen(false),
      Tab: () => setOpen(false),
    };
    const move = moves[event.key];
    if (!move) return;
    if (event.key !== "Tab") event.preventDefault();
    move();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openList();
      }
      return;
    }
    handleListKey(event);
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
        aria-activedescendant={open && visibleOptions[active] ? `${id}-${active}` : undefined}
        aria-busy={loading}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        title={icon ? `${label}: ${selected?.label ?? ""}` : undefined}
        className={icon ? `grid size-9 place-items-center rounded-lg transition-colors disabled:opacity-70 ${open ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/10 hover:text-white"}` : `flex w-full items-center justify-between gap-3 rounded-xl bg-white px-3.5 py-2.5 text-left text-sm font-semibold text-ink ring-1 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-ink disabled:cursor-not-allowed disabled:opacity-70 ${
          open ? "ring-2 ring-ink" : "ring-line hover:ring-ink/30"
        }`}
      >
        {icon ? (
          loading ? <Loader2 className="size-5 animate-spin" /> : icon
        ) : (
          <span className="min-w-0 truncate">{selected?.label ?? ""}</span>
        )}
        {icon ? null : loading ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-brand" />
        ) : (
          <ChevronDown className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        )}
      </button>

      {open && (
        <div
          ref={popover}
          style={place}
          // Inside a <label> (Field) a click would be passed on to the button and reopen the list.
          onClick={(event) => event.preventDefault()}
          className="fixed z-50 flex flex-col overflow-hidden rounded-xl bg-white shadow-xl shadow-ink/15 ring-1 ring-ink/10"
        >
          {searchable && (
            <div className="shrink-0 border-b border-line p-1.5">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 size-4 text-muted" />
                <input
                  ref={searchInput}
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={(e) => handleListKey(e, true)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="w-full rounded-lg bg-surface py-1.5 pl-8 pr-7 text-sm text-ink placeholder:text-muted/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-ink"
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Aramayı temizle"
                    onClick={() => {
                      setQuery("");
                      setActive(0);
                      searchInput.current?.focus();
                    }}
                    className="absolute right-2 grid size-5 place-items-center rounded text-muted hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className="overflow-auto p-1.5">
            {visibleOptions.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs font-semibold text-muted">Sonuç bulunamadı.</li>
            ) : (
              visibleOptions.map((option, index) => {
                const isSelected = option.value === current;
                const heading = option.group && option.group !== visibleOptions[index - 1]?.group;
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
                    } ${isSelected ? "font-bold text-ink" : "text-ink/85"} ${option.dim ? "opacity-45" : ""}`}
                  >
                    <Check className={`mt-0.5 size-4 shrink-0 text-brand ${isSelected ? "" : "invisible"}`} />
                    <span className="min-w-0">
                      {option.label}
                      {option.hint && <span className="block text-xs font-normal text-muted">{option.hint}</span>}
                    </span>
                  </li>,
                ];
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
