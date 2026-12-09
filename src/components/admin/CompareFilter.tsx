"use client";

import { useState } from "react";
import { Filter } from "lucide-react";
import CheckDropdown, { type CheckOption } from "./CheckDropdown";
import { buttonClass } from "./ui";

// Which courses and which kinds of survey (Dönem İçi, Dönem Sonu, …) Ders Karşılaştırma shows.
// A plain GET form: the choice lives in the address, so it survives a reload. Nothing ticked = all.
export default function CompareFilter({
  year,
  courses,
  kinds,
  pickedCourses,
  pickedKinds,
}: {
  year: number | null;
  courses: CheckOption[];
  kinds: CheckOption[];
  pickedCourses: string[];
  pickedKinds: string[];
}) {
  const [c, setC] = useState(() => new Set(pickedCourses));
  const [k, setK] = useState(() => new Set(pickedKinds));
  const toggle = (set: typeof setC) => (value: string) =>
    set((prev) => {
      const next = new Set(prev);
      if (!next.delete(value)) next.add(value);
      return next;
    });

  return (
    <form className="grid gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-ink/5 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
      {year && <input type="hidden" name="year" value={year} />}
      <div>
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Dersler</p>
        <CheckDropdown name="c" options={courses} checked={c} onToggle={toggle(setC)} empty="Bütün dersler" />
      </div>
      <div>
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted">Anketler</p>
        <CheckDropdown name="t" options={kinds} checked={k} onToggle={toggle(setK)} empty="Bütün anketler" />
      </div>
      <button type="submit" className={`${buttonClass("navy")} sm:mt-6`}>
        <Filter className="size-4" /> Karşılaştır
      </button>
    </form>
  );
}
