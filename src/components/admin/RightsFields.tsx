"use client";

import { useState } from "react";
import { useOnFormReset } from "./forms";
import CheckDropdown from "./CheckDropdown";

type Box = { id: string; name: string; kind: "EVENTS" | "COURSES" | "SAMPLES" };
type Role = "ADMIN" | "SUPERADMIN";

const kindLabel = { EVENTS: "Etkinlikler", COURSES: "Ders anketleri", SAMPLES: "Örnekler" };

// Role and boxes of the user form (actions.ts readRights). An admin gets boxes. A superadmin sees
// everything, so a new one needs none; an existing one (seenBoxesLabel) may pick the boxes their
// lists show.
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
  const pickedKey = picked.join(",");
  const root = useOnFormReset<HTMLDivElement>(() => {
    setRole(initialRole);
    setChosen(new Set(pickedKey ? pickedKey.split(",") : []));
  }, [initialRole, pickedKey]);
  const asSuper = role === "SUPERADMIN";
  const boxes = asSuper ? allBoxes : adminBoxes;
  const showBoxes = !asSuper || seenBoxesLabel !== undefined;
  const toggle = (id: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div ref={root} className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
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
            <CheckDropdown
              name="departmentIds"
              options={boxes.map((box) => ({ value: box.id, label: box.name, hint: kindLabel[box.kind] }))}
              checked={chosen}
              onToggle={toggle}
              empty={asSuper ? "Hepsi" : "Bölüm seçin"}
            />
          )}
        </div>
      )}
    </div>
  );
}
