"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ActionForm, SubmitButton, useOnFormReset, type FormAction } from "./forms";
import { Field, buttonClass, inputClass } from "./ui";
import { MAX_POINTS, MIN_POINTS, type Scale } from "@/lib/scales";

// Add / edit form for a rating scale: its name, the line shown above its questions, and its
// points from the lowest (1) up, each in Turkish and (optionally) English.
export default function ScaleForm({ action, scale, submit }: { action: FormAction; scale?: Scale; submit: string }) {
  const startRows = () =>
    scale
      ? scale.points.map((p, key) => ({ key, tr: p.tr, en: p.en === p.tr ? "" : p.en }))
      : Array.from({ length: 5 }, (_, key) => ({ key, tr: "", en: "" }));
  const [rows, setRows] = useState(startRows);
  const root = useOnFormReset<HTMLDivElement>(() => setRows(startRows()), [scale]);
  const setRow = (key: number, part: "tr" | "en", value: string) =>
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [part]: value } : row)));

  return (
    <ActionForm action={action} className="mt-4">
      {scale && <input type="hidden" name="id" value={scale.id} />}
      <div ref={root} className="grid gap-4 sm:grid-cols-2">
        <Field label="Ölçek adı" hint="Yalnızca panelde görünür (ör. 5’li katılım, Kazanım düzeyi)." className="sm:col-span-2">
          <input name="name" required defaultValue={scale?.name} className={inputClass} />
        </Field>
        <Field label="Açıklama (TR)" hint="Soruların üstünde görünür.">
          <input name="hintTr" defaultValue={scale?.hint.tr} placeholder="Her ifade için bir seçenek işaretleyin." className={inputClass} />
        </Field>
        <Field label="Açıklama (EN)" hint="Boş bırakılırsa Türkçesi kullanılır.">
          <input name="hintEn" defaultValue={scale?.hint.en} placeholder="Mark one option for each statement." className={inputClass} />
        </Field>
        <fieldset className="min-w-0 sm:col-span-2">
          <legend className="text-xs font-bold uppercase tracking-wider text-muted">Puanlar (en düşükten en yükseğe)</legend>
          <p className="mt-1 text-xs text-muted">
            1 en düşük puandır. {MIN_POINTS}–{MAX_POINTS} puan olabilir; İngilizcesi boş bırakılırsa Türkçesi kullanılır.
          </p>
          <div className="mt-2 space-y-2">
            {rows.map((row, index) => (
              <div key={row.key} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-black text-white">{index + 1}</span>
                <input
                  name="optionTr"
                  required
                  value={row.tr}
                  onChange={(e) => setRow(row.key, "tr", e.target.value)}
                  placeholder={index === 0 ? "Kesinlikle katılmıyorum" : "Türkçe"}
                  aria-label={`${index + 1} puanın adı (TR)`}
                  className={inputClass}
                />
                <input
                  name="optionEn"
                  value={row.en}
                  onChange={(e) => setRow(row.key, "en", e.target.value)}
                  placeholder={index === 0 ? "Strongly disagree" : "English"}
                  aria-label={`${index + 1} puanın adı (EN)`}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((r) => r.key !== row.key))}
                  disabled={rows.length <= MIN_POINTS}
                  aria-label={`${index + 1} puanı sil`}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-brand disabled:opacity-30"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRows((prev) => [...prev, { key: Math.max(-1, ...prev.map((r) => r.key)) + 1, tr: "", en: "" }])}
            disabled={rows.length >= MAX_POINTS}
            className={`${buttonClass("outline", "sm")} mt-2 ml-9`}
          >
            <Plus className="size-4" /> Puan ekle
          </button>
        </fieldset>
      </div>
      <SubmitButton tone="navy" className="mt-4">
        {submit}
      </SubmitButton>
    </ActionForm>
  );
}
