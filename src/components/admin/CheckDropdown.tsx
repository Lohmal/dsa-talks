"use client";

import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";

export type CheckOption = { value: string; label: string; hint?: string };

// A drop-down of checkboxes (boxes of an admin, people of "Kimler görebilir"): one line closed,
// so a long list does not stretch the form. It opens in the page's flow, so a card's rounded
// corners never cut it off. The parent keeps what is ticked.
export default function CheckDropdown({
  name,
  options,
  checked,
  onToggle,
  empty,
}: {
  name: string;
  options: CheckOption[];
  checked: Set<string>;
  onToggle: (value: string) => void;
  empty: string; // shown closed when nothing is ticked
}) {
  const [query, setQuery] = useState("");
  const names = options.filter((option) => checked.has(option.value)).map((option) => option.label);
  const all = options.length > 1 && names.length === options.length;
  const matches = (option: CheckOption) => option.label.toLocaleLowerCase("tr").includes(query.trim().toLocaleLowerCase("tr"));
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line hover:ring-ink/30 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 truncate">{all ? "Hepsi" : names.length ? names.join(", ") : empty}</span>
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="mt-1 rounded-xl bg-white p-1.5 ring-1 ring-line">
        <label className="mb-1 flex items-center gap-2 rounded-lg bg-surface px-2.5 py-2">
          <Search className="size-4 shrink-0 text-muted" />
          {/* No name: the search is not sent; Enter does not submit the form. */}
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
            placeholder="Ara…"
            aria-label="Ara"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
          />
        </label>
        <div className="max-h-64 space-y-1 overflow-y-auto">
          {/* No name: ticks or clears every option; only the options themselves are sent. */}
          {options.length > 1 && !query.trim() && (
            <label className="flex cursor-pointer items-center gap-3 rounded-lg border-b border-line px-2.5 py-2 text-sm font-bold text-ink hover:bg-surface">
              <input
                type="checkbox"
                checked={all}
                onChange={() => options.forEach((option) => checked.has(option.value) === all && onToggle(option.value))}
                className="size-4 shrink-0 accent-brand"
              />
              Hepsi
            </label>
          )}
          {/* Options not matching the search are only hidden, so their ticks are still sent. */}
          {options.map((option) => (
            <label key={option.value} className={`${matches(option) ? "flex" : "hidden"} cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-semibold text-ink hover:bg-surface`}>
              <input
                type="checkbox"
                name={name}
                value={option.value}
                checked={checked.has(option.value)}
                onChange={() => onToggle(option.value)}
                className="size-4 shrink-0 accent-brand"
              />
              <span className="min-w-0 flex-1">{option.label}</span>
              {option.hint && <span className="shrink-0 text-xs font-medium text-muted">{option.hint}</span>}
            </label>
          ))}
          {!options.some(matches) && <p className="px-2.5 py-2 text-sm text-muted">Sonuç yok.</p>}
        </div>
      </div>
    </details>
  );
}
