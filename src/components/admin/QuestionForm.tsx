"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { ActionForm, SubmitButton, useOnFormReset, type FormAction } from "./forms";
import { Field, buttonClass, inputClass } from "./ui";
import Select from "./Select";
import { descendantIds, type QuestionConditionData } from "@/lib/conditions";

type QuestionType = "RATING" | "TEXT" | "CHOICE";

export type EditableQuestion = {
  id: string;
  number: number; // 1-based position in the edition's question list
  type: QuestionType;
  textTr: string;
  textEn: string;
  required: boolean;
  options: { tr: string; en: string }[];
  allowOther: boolean;
  singleChoice: boolean;
  showIf: QuestionConditionData | null;
};

const TYPES = [
  { value: "RATING", label: "5’li puan", hint: "Kesinlikle katılıyorum … Kesinlikle katılmıyorum" },
  { value: "CHOICE", label: "Seçenekli soru", hint: "Tek seçim (Evet/Hayır gibi) veya çoklu seçim, isteğe bağlı “Diğer” alanı" },
  { value: "TEXT", label: "Yazılı cevap", hint: "Serbest metin" },
];

const RATING_LABELS: Record<number, string> = {
  5: "Kesinlikle katılıyorum",
  4: "Katılıyorum",
  3: "Kararsızım",
  2: "Katılmıyorum",
  1: "Kesinlikle katılmıyorum",
};

const RATINGS = [5, 4, 3, 2, 1] as const;

const truncate = (text: string, max = 72) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

// Add / edit form for a survey question. Choice options are rows of a Turkish and an (optional)
// English box, with a preview below. Optional conditional visibility links
// this question to a specific answer on another RATING or CHOICE question.
export default function QuestionForm({
  action,
  question,
  candidates,
  submit,
}: {
  action: FormAction;
  question?: EditableQuestion;
  candidates: EditableQuestion[];
  submit: string;
}) {
  const [type, setType] = useState<QuestionType>(question?.type ?? "RATING");
  const [parentId, setParentId] = useState<string>(question?.showIf?.questionId ?? "");
  const [selectedRatings, setSelectedRatings] = useState<number[]>(question?.showIf?.ratings ?? []);
  const [selectedChoices, setSelectedChoices] = useState<string[]>(question?.showIf?.choices ?? []);
  const [otherTrigger, setOtherTrigger] = useState<boolean>(question?.showIf?.other ?? false);
  const startRows = () =>
    question?.options.length
      ? question.options.map((o, i) => ({ key: i, tr: o.tr, en: o.en === o.tr ? "" : o.en }))
      : [0, 1].map((key) => ({ key, tr: "", en: "" }));
  const [rows, setRows] = useState(startRows);
  const [textTr, setTextTr] = useState(question?.textTr ?? "");
  const [singleChoice, setSingleChoice] = useState(question?.singleChoice ?? false);
  const [allowOther, setAllowOther] = useState(question?.allowOther ?? false);
  // A form is reset after saving; the parts kept here follow it.
  const root = useOnFormReset<HTMLDivElement>(() => {
    setType(question?.type ?? "RATING");
    setRows(startRows());
    setTextTr(question?.textTr ?? "");
    setSingleChoice(question?.singleChoice ?? false);
    setAllowOther(question?.allowOther ?? false);
    setParentId(question?.showIf?.questionId ?? "");
    setSelectedRatings(question?.showIf?.ratings ?? []);
    setSelectedChoices(question?.showIf?.choices ?? []);
    setOtherTrigger(question?.showIf?.other ?? false);
  }, [question]);
  const setRow = (key: number, part: "tr" | "en", value: string) =>
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [part]: value } : row)));
  const addRow = () => setRows((prev) => [...prev, { key: Math.max(-1, ...prev.map((r) => r.key)) + 1, tr: "", en: "" }]);
  const removeRow = (key: number) => setRows((prev) => (prev.length > 2 ? prev.filter((row) => row.key !== key) : prev));

  const blocked = question ? new Set([question.id, ...descendantIds(question.id, candidates)]) : new Set<string>();
  const eligibleParents = candidates.filter((q) => !blocked.has(q.id) && (q.type === "RATING" || q.type === "CHOICE"));
  const parent = eligibleParents.find((q) => q.id === parentId) ?? null;

  const parentOptions = [
    { value: "", label: "Her zaman göster (koşul yok)" },
    ...eligibleParents.map((q) => ({
      value: q.id,
      label: `${q.number}. ${truncate(q.textTr)}`,
      hint: q.type === "RATING" ? "5’li puan" : q.singleChoice ? "Tek seçim" : "Çoklu seçim",
    })),
  ];

  const onParentChange = (next: string) => {
    setParentId(next);
    if (next === question?.showIf?.questionId) {
      setSelectedRatings(question.showIf.ratings);
      setSelectedChoices(question.showIf.choices);
      setOtherTrigger(question.showIf.other);
    } else {
      setSelectedRatings([]);
      setSelectedChoices([]);
      setOtherTrigger(false);
    }
  };

  const toggleRating = (score: number) =>
    setSelectedRatings((prev) => (prev.includes(score) ? prev.filter((n) => n !== score) : [...prev, score]));

  const toggleChoice = (value: string) =>
    setSelectedChoices((prev) => (prev.includes(value) ? prev.filter((c) => c !== value) : [...prev, value]));

  return (
    <ActionForm action={action} className="mt-4">
      {question && <input type="hidden" name="id" value={question.id} />}
      <div ref={root} className="grid gap-4 sm:grid-cols-2">
        <Field label="Soru (TR)">
          <textarea
            name="textTr"
            required
            rows={2}
            value={textTr}
            onChange={(e) => setTextTr(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Soru (EN)" hint="Boş bırakılırsa Türkçe metin kullanılır.">
          <textarea name="textEn" rows={2} defaultValue={question?.textEn} className={inputClass} />
        </Field>
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Soru tipi</span>
          <Select
            label="Soru tipi"
            name="type"
            options={TYPES}
            value={type}
            onChange={(next) => setType(next as QuestionType)}
            className="mt-1.5"
          />
        </div>
        <label className="flex items-center gap-3 self-end rounded-xl px-1 py-2.5 text-sm font-semibold text-ink">
          <input type="checkbox" name="required" defaultChecked={question?.required ?? true} className="size-4 accent-brand" />
          Zorunlu soru
        </label>

        {type === "CHOICE" && (
          <>
            <fieldset className="min-w-0 sm:col-span-2">
              <legend className="text-xs font-bold uppercase tracking-wider text-muted">Seçenekler</legend>
              <p className="mt-1 text-xs text-muted">İngilizcesi boş bırakılırsa Türkçesi kullanılır. Boş satırlar alınmaz.</p>
              <div className="mt-2 space-y-2">
                {rows.map((row, index) => (
                  <div key={row.key} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right text-xs font-bold tabular-nums text-muted">{index + 1}</span>
                    <input
                      name="optionTr"
                      value={row.tr}
                      onChange={(e) => setRow(row.key, "tr", e.target.value)}
                      placeholder={index === 0 ? "Evet" : index === 1 ? "Hayır" : "Türkçe"}
                      aria-label={`${index + 1}. seçenek (TR)`}
                      className={inputClass}
                    />
                    <input
                      name="optionEn"
                      value={row.en}
                      onChange={(e) => setRow(row.key, "en", e.target.value)}
                      placeholder={index === 0 ? "Yes" : index === 1 ? "No" : "English"}
                      aria-label={`${index + 1}. seçenek (EN)`}
                      className={inputClass}
                    />
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      disabled={rows.length <= 2}
                      aria-label={`${index + 1}. seçeneği sil`}
                      className="grid size-9 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-brand disabled:opacity-30"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" onClick={addRow} className={`${buttonClass("outline", "sm")} mt-2 ml-7`}>
                <Plus className="size-4" /> Seçenek ekle
              </button>
            </fieldset>
            <label className="flex items-center gap-3 rounded-xl px-1 py-1 text-sm font-semibold text-ink sm:col-span-2">
              <input
                type="checkbox"
                name="singleChoice"
                checked={singleChoice}
                onChange={(e) => setSingleChoice(e.target.checked)}
                className="size-4 accent-brand"
              />
              Tek seçim (katılımcı yalnızca bir seçenek işaretleyebilsin — ör. Evet / Hayır)
            </label>
            <label className="flex items-center gap-3 rounded-xl px-1 py-1 text-sm font-semibold text-ink sm:col-span-2">
              <input
                type="checkbox"
                name="allowOther"
                checked={allowOther}
                onChange={(e) => setAllowOther(e.target.checked)}
                className="size-4 accent-brand"
              />
              “Diğer” alanı ekle (katılımcı listede olmayan bir cevap yazabilsin)
            </label>
          </>
        )}

        {eligibleParents.length > 0 && (
          <div className="rounded-2xl bg-surface p-4 ring-1 ring-line sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">Koşullu gösterim (isteğe bağlı)</span>
            <p className="mt-1 text-xs text-muted">
              Bu sorunun yalnızca başka bir soruya belirli bir cevap verildiğinde açılmasını istiyorsanız üst soruyu ve tetikleyen
              cevapları seçin.
            </p>
            <Select
              label="Bağlı olunan soru"
              name="showIfQuestionId"
              options={parentOptions}
              value={parent ? parent.id : ""}
              onChange={onParentChange}
              className="mt-3"
            />

            {parent?.type === "RATING" && (
              <div className="mt-3">
                <p className="text-xs font-bold text-ink">Hangi puanlar seçilirse bu soru görünsün?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {RATINGS.map((score) => {
                    const checked = selectedRatings.includes(score);
                    return (
                      <label
                        key={score}
                        title={RATING_LABELS[score]}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ring-1 transition ${
                          checked ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-ink/40"
                        }`}
                      >
                        <input
                          type="checkbox"
                          name="showIfRatings"
                          value={score}
                          checked={checked}
                          onChange={() => toggleRating(score)}
                          className="sr-only"
                        />
                        <span className="tabular-nums">{score}</span>
                        <span className={checked ? "text-white/80" : "text-muted"}>{RATING_LABELS[score]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {parent?.type === "CHOICE" && (
              <div className="mt-3">
                <p className="text-xs font-bold text-ink">Hangi seçenekler işaretlenirse bu soru görünsün?</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {parent.options.map((opt) => {
                    const checked = selectedChoices.includes(opt.tr);
                    return (
                      <label
                        key={opt.tr}
                        className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ring-1 transition ${
                          checked ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-ink/40"
                        }`}
                      >
                        <input
                          type="checkbox"
                          name="showIfChoices"
                          value={opt.tr}
                          checked={checked}
                          onChange={() => toggleChoice(opt.tr)}
                          className="sr-only"
                        />
                        {opt.tr}
                      </label>
                    );
                  })}
                  {parent.allowOther && (
                    <label
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold ring-1 transition ${
                        otherTrigger ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-ink/40"
                      }`}
                    >
                      <input
                        type="checkbox"
                        name="showIfOther"
                        checked={otherTrigger}
                        onChange={(e) => setOtherTrigger(e.target.checked)}
                        className="sr-only"
                      />
                      “Diğer” alanı doldurulursa
                    </label>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Roughly how the participant sees the question. */}
      <div className="mt-4 rounded-2xl border border-dashed border-line p-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Önizleme</p>
        <p className="mt-2 font-bold text-ink">{textTr || "Soru metni"}</p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-ink">
          {type === "RATING" &&
            RATINGS.map((score) => (
              <span key={score} className="rounded-xl px-3 py-2 ring-1 ring-line">
                {RATING_LABELS[score]}
              </span>
            ))}
          {type === "CHOICE" &&
            [...rows.filter((row) => row.tr.trim()).map((row) => row.tr), ...(allowOther ? ["Diğer: …"] : [])].map((label) => (
              <span key={label} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 ring-1 ring-line">
                <span className={`size-3.5 ring-1 ring-muted ${singleChoice ? "rounded-full" : "rounded"}`} />
                {label}
              </span>
            ))}
          {type === "TEXT" && <span className="h-16 w-full rounded-xl ring-1 ring-line" />}
        </div>
      </div>

      <SubmitButton tone="navy" className="mt-4">
        {submit}
      </SubmitButton>
    </ActionForm>
  );
}
