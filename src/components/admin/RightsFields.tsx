"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

type Box = { id: string; name: string; kind: "EVENTS" | "COURSES" | "SAMPLES" };
type Role = "ADMIN" | "SUPERADMIN";

const kindLabel = { EVENTS: "Etkinlikler", COURSES: "Ders anketleri", SAMPLES: "Örnekler" };

// Role and boxes of the user form (actions.ts readRights). An admin gets boxes. A superadmin sees
// everything, so a new one needs none; an existing one (seenBoxesLabel) may pick the boxes their
// lists show. The boxes sit in a drop-down, so many boxes do not stretch the form.
export default function RightsFields({
  showRole,
  role: initialRole,
  adminBoxes,
  allBoxes,
  picked,
  seenBoxesLabel,
}: {
  showRole: boolean;
  role: Role;
  adminBoxes: Box[];
  allBoxes: Box[];
  picked: string[];
  seenBoxesLabel?: string;
}) {
  const [role, setRole] = useState<Role>(initialRole);
  const [chosen, setChosen] = useState(() => new Set(picked));
  const asSuper = role === "SUPERADMIN";
  const boxes = asSuper ? allBoxes : adminBoxes;
  const showBoxes = !asSuper || seenBoxesLabel !== undefined;
  const names = boxes.filter((box) => chosen.has(box.id)).map((box) => box.name);
  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
      {showRole && (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-bold text-ink">Yetki</legend>
          {(
            [
              { value: "ADMIN", label: "Admin", hint: "Yalnızca seçilen bölümler" },
              { value: "SUPERADMIN", label: "Süper admin", hint: "Her şeyi görür ve yönetir" },
            ] as const
          ).map((option) => (
            <label key={option.value} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
              <input
                type="radio"
                name="role"
                value={option.value}
                checked={role === option.value}
                onChange={() => setRole(option.value)}
                className="size-4 accent-brand"
              />
              <span>
                {option.label} <span className="block text-xs font-medium text-muted">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {showBoxes && (
        <div className="min-w-0">
          <p className="mb-2 text-sm font-bold text-ink">{asSuper ? seenBoxesLabel : "Bölümler"}</p>
          {asSuper && (
            <p className="mb-2 text-xs text-muted">
              Seçilmeyen bölümler menüde ve listelerde görünmez; yetki değişmez. Hiçbiri seçilmezse hepsi görünür.
            </p>
          )}
          {boxes.length === 0 ? (
            <p className="text-sm text-muted">Henüz bölüm yok; Bölümler sayfasından ekleyin.</p>
          ) : (
            <details className="group relative">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line hover:ring-ink/30 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 truncate">
                  {names.length ? names.join(", ") : asSuper ? "Hepsi" : "Bölüm seçin"}
                </span>
                <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
              </summary>
              <div className="absolute inset-x-0 z-20 mt-1 max-h-72 space-y-1 overflow-y-auto rounded-xl bg-white p-1.5 shadow-lg ring-1 ring-line">
                {boxes.map((box) => (
                  <label key={box.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-semibold text-ink hover:bg-surface">
                    <input
                      type="checkbox"
                      name="departmentIds"
                      value={box.id}
                      checked={chosen.has(box.id)}
                      onChange={() => toggle(box.id)}
                      className="size-4 shrink-0 accent-brand"
                    />
                    <span className="min-w-0 flex-1">{box.name}</span>
                    <span className="shrink-0 text-xs font-medium text-muted">{kindLabel[box.kind]}</span>
                  </label>
                ))}
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
