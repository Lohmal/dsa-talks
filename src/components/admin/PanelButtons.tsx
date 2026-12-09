"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { buttonClass } from "./ui";

export type Panel = { key: string; label: string; icon: React.ReactNode; primary?: boolean; content: React.ReactNode };

// Buttons side by side, each opening its panel below (one at a time) with a clear way to close it.
// Closed panels stay mounted (hidden), so a half-filled form is not lost when switching.
export default function PanelButtons({ panels, initial = null }: { panels: Panel[]; initial?: string | null }) {
  const [open, setOpen] = useState<string | null>(initial);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {panels.map((panel) => (
          <button
            key={panel.key}
            type="button"
            aria-expanded={open === panel.key}
            aria-controls={`panel-${panel.key}`}
            onClick={() => setOpen(open === panel.key ? null : panel.key)}
            className={buttonClass(open === panel.key ? "navy" : panel.primary ? "primary" : "outline")}
          >
            {open === panel.key ? <X className="size-4" /> : panel.icon}
            {open === panel.key ? "Kapat" : panel.label}
          </button>
        ))}
      </div>
      {panels.map((panel) => (
        <section
          key={panel.key}
          id={`panel-${panel.key}`}
          hidden={open !== panel.key}
          aria-label={panel.label}
          className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-ink/5"
        >
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <h2 className="font-extrabold text-ink">{panel.label}</h2>
            <button
              type="button"
              onClick={() => setOpen(null)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-bold text-muted transition-colors hover:bg-surface hover:text-ink"
            >
              <X className="size-4" /> Kapat
            </button>
          </header>
          <div className="p-5 sm:p-6">{panel.content}</div>
        </section>
      ))}
    </div>
  );
}
