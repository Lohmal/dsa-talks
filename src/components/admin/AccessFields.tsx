"use client";

import { useState } from "react";

export type Person = { id: string; name: string };

// "Kimler görebilir": everyone of the box (but those ticked) or only those ticked. The admin
// filling it in always sees it and superadmins see everything, so neither is listed
// (src/lib/access.ts accessList keeps the same rules on the server).
export default function AccessFields({
  people,
  selected = false,
  ids = [],
  note,
}: {
  people: Person[];
  selected?: boolean;
  ids?: string[];
  note?: string;
}) {
  const [mode, setMode] = useState(selected ? "selected" : "all");
  const [picked, setPicked] = useState(() => new Set(ids));
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <fieldset className="min-w-0 space-y-3 rounded-2xl p-4 ring-1 ring-line">
      <legend className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">Kimler görebilir ve düzenleyebilir</legend>
      <p className="text-xs text-muted">
        Siz ve süper adminler her zaman görürsünüz.{note ? ` ${note}` : ""}
      </p>
      {people.length === 0 ? (
        <>
          <input type="hidden" name="accessMode" value="all" />
          <p className="text-sm text-muted">Bu bölümde başka admin yok; bölüme eklenen adminler görür.</p>
        </>
      ) : (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { value: "all", label: "Bölümdeki herkes", hint: "Bölüme sonradan eklenenler de görür" },
              { value: "selected", label: "Yalnızca seçtiklerim", hint: "Bölüme sonradan eklenenler görmez" },
            ].map((option) => (
              <label key={option.value} className="flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ring-line">
                <input
                  type="radio"
                  name="accessMode"
                  value={option.value}
                  checked={mode === option.value}
                  onChange={() => setMode(option.value)}
                  className="mt-0.5 size-4 accent-brand"
                />
                <span>
                  <span className="block font-bold text-ink">{option.label}</span>
                  <span className="block text-xs text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
          <div>
            <p className="mb-2 text-sm font-bold text-ink">{mode === "all" ? "Hariç tut (görmesin)" : "Görebilecekler"}</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {people.map((person) => (
                <label key={person.id} className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                  <input
                    type="checkbox"
                    name="accessUserIds"
                    value={person.id}
                    checked={picked.has(person.id)}
                    onChange={() => toggle(person.id)}
                    className="size-4 shrink-0 accent-brand"
                  />
                  <span className="min-w-0 wrap-break-word">{person.name}</span>
                </label>
              ))}
            </div>
          </div>
        </>
      )}
    </fieldset>
  );
}
