import { ArrowDown, ArrowUp, CopyPlus, CornerDownRight, Download, Gauge, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { adminEdition, editionLabel } from "@/lib/editions";
import type { Question, Section } from "@prisma/client";
import { getQuestions, getScales, getSections } from "@/lib/survey";
import { DEFAULT_SCALE, scaleById, type Scale } from "@/lib/scales";
import { conditionSummary, normalizeCondition } from "@/lib/conditions";
import { Badge, Card, EmptyState, PageHeader, buttonClass } from "@/components/admin/ui";
import Select from "@/components/admin/Select";
import PanelButtons from "@/components/admin/PanelButtons";
import { copyOptionsOf, eventForms } from "@/lib/adminEvents";
import QuestionForm, { type EditableQuestion, type FormSection } from "@/components/admin/QuestionForm";
import ScaleForm from "@/components/admin/ScaleForm";
import { Field, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import {
  createQuestion,
  createScale,
  createSection,
  deleteQuestion,
  deleteScale,
  deleteSection,
  duplicateQuestion,
  importQuestions,
  moveQuestion,
  moveSection,
  updateQuestion,
  updateScale,
  updateSection,
} from "@/app/(event)/admin/actions";

export const metadata = { title: "Sorular" };

// Only the fields the form needs, as plain data for the client component.
const editable = (q: Question, number: number, known: Set<string>): EditableQuestion => ({
  id: q.id,
  number,
  type: q.type,
  textTr: q.textTr,
  textEn: q.textEn,
  required: q.required,
  options: q.options.map(({ tr, en }) => ({ tr, en })),
  allowOther: q.allowOther,
  singleChoice: q.singleChoice === true,
  showIf: normalizeCondition(q.showIf),
  // A question of a deleted section counts as in no section, as on the survey page.
  sectionId: q.sectionId && known.has(q.sectionId) ? q.sectionId : null,
});

export default async function QuestionsPage({ searchParams }: PageProps<"/admin/questions">) {
  await requireAdmin();
  const [edition, forms, params] = await Promise.all([adminEdition(), eventForms(), searchParams]);
  const [questions, sections, scales] = await Promise.all([getQuestions(edition.id), getSections(edition.id), getScales()]);
  const known = new Set(sections.map((section) => section.id));
  const sectionOf = (q: Question) => (q.sectionId && known.has(q.sectionId) ? q.sectionId : null);
  // The parts as the survey shows them: questions in no section first, then each section.
  const parts: { section: Section | null; questions: Question[] }[] = [
    { section: null, questions: questions.filter((q) => sectionOf(q) === null) },
    ...sections.map((section) => ({ section, questions: questions.filter((q) => sectionOf(q) === section.id) })),
  ];
  const formSections: FormSection[] = sections.map((section) => {
    const scale = scaleById(scales, section.scaleId);
    return { id: section.id, title: section.titleTr, scaleName: scale.name, points: scale.points.map((p) => p.tr) };
  });
  const scaleOptions = [
    { value: "", label: DEFAULT_SCALE.name, hint: `${DEFAULT_SCALE.points.length} puan · hazır ölçek` },
    ...scales.map((scale) => ({ value: scale.id, label: scale.name, hint: `${scale.points.length} puan` })),
  ];
  // "Başka anketten soru al": any survey the admin sees, or a sample; its questions once chosen.
  const sources = forms.sources
    .filter((event) => event.template === "EVENT")
    .flatMap((event) => copyOptionsOf(event, forms.boxName(event.departmentId), false, event.departmentId === forms.samples))
    .filter((option) => option.value !== edition.id);
  const from = sources.find((option) => option.value === params.from)?.value;
  const fromQuestions = from ? await getQuestions(from) : [];
  // Numbered in the order shown (section by section).
  const editableQuestions = parts.flatMap((part) => part.questions).map((q, index) => editable(q, index + 1, known));
  const byId = new Map(editableQuestions.map((q) => [q.id, q]));

  // How many sections of this survey use each scale (shown in the scale list).
  const scaleUsage = new Map<string, number>();
  for (const section of sections) if (section.scaleId) scaleUsage.set(section.scaleId, (scaleUsage.get(section.scaleId) ?? 0) + 1);

  // Count direct dependents so deleting a parent question shows a clear warning.
  const dependentCount = new Map<string, number>();
  for (const q of editableQuestions) {
    if (q.showIf) dependentCount.set(q.showIf.questionId, (dependentCount.get(q.showIf.questionId) ?? 0) + 1);
  }

  return (
    <>
      <PageHeader
        title={`Anket Soruları · ${editionLabel(edition)}`}
        description={`${edition.event.surveyOnly ? "Bu anketin" : "Etkinlik Memnuniyet Anketi’nin"} soruları. Değişiklikler anket sayfasına hemen yansır; verilmiş yanıtlar soru metniyle birlikte saklandığı için bozulmaz.`}
      />

      <PanelButtons
        initial={from ? "import" : questions.length === 0 ? "new" : null}
        panels={[
          {
            key: "new",
            label: "Yeni soru",
            icon: <Plus className="size-4" />,
            primary: true,
            content: (
              <QuestionForm action={createQuestion} candidates={editableQuestions} sections={formSections} submit="Soruyu ekle" />
            ),
          },
          {
            key: "section",
            label: "Yeni soru bölümü",
            icon: <Layers className="size-4" />,
            content: (
              <>
                <p className="text-sm text-muted">
                  Her bölüm ankette ayrı bir sayfa olur (İleri / Geri ile geçilir); puanlı soruları bölümün ölçeğiyle sorulur.
                </p>
                <ActionForm action={createSection}>
                  <SectionFields scaleOptions={scaleOptions} />
                  <SubmitButton tone="navy" className="mt-4">
                    Bölümü ekle
                  </SubmitButton>
                </ActionForm>
              </>
            ),
          },
          {
            key: "scales",
            label: "Puan ölçekleri",
            icon: <Gauge className="size-4" />,
            content: <ScaleLibrary scales={scales} usage={scaleUsage} />,
          },
          ...(sources.length > 0
            ? [
                {
                  key: "import",
                  label: "Başka anketten soru al",
                  icon: <Download className="size-4" />,
                  content: (
                    <>
                      <form className="flex flex-wrap items-end gap-2">
                        <Select
                          name="from"
                          label="Kaynak anket"
                          options={[{ value: "", label: "Anket seçin" }, ...sources]}
                          defaultValue={from ?? ""}
                          searchable
                          searchPlaceholder="Anket veya ders ara…"
                          className="min-w-0 flex-1"
                        />
                        <button type="submit" className={buttonClass("outline")}>
                          Soruları göster
                        </button>
                      </form>
                      {from && (
                        <ActionForm action={importQuestions} className="mt-4">
                          <input type="hidden" name="from" value={from} />
                          {fromQuestions.length === 0 ? (
                            <p className="text-sm text-muted">Bu ankette soru yok.</p>
                          ) : (
                            <ul className="space-y-1">
                              {fromQuestions.map((q, index) => (
                                <li key={q.id}>
                                  <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2.5 py-2 text-sm hover:bg-surface">
                                    <input type="checkbox" name="questionIds" value={q.id} defaultChecked className="mt-0.5 size-4 shrink-0 accent-brand" />
                                    <span className="w-5 shrink-0 text-right font-bold tabular-nums text-muted">{index + 1}</span>
                                    <span className="min-w-0 font-semibold text-ink">{q.textTr}</span>
                                  </label>
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="mt-3 text-xs text-muted">Seçilenler bu anketin sonuna eklenir. Koşullu bir soru, bağlı olduğu soruyla birlikte alınırsa koşulunu korur.</p>
                          <SubmitButton className="mt-3">
                            <Download className="size-4" /> Seçilenleri ekle
                          </SubmitButton>
                        </ActionForm>
                      )}
                    </>
                  ),
                },
              ]
            : []),
        ]}
      />

      {questions.length === 0 && sections.length === 0 ? (
        <Card>
          <EmptyState>Henüz soru yok. Yukarıdan yeni soru yazın ya da başka bir anketten alın.</EmptyState>
        </Card>
      ) : (
        <div className="space-y-6">
          {parts.map(({ section, questions: own }, partIndex) => {
            // The untitled part is shown only when it has questions (or there are no sections).
            if (!section && own.length === 0 && sections.length > 0) return null;
            const scale = scaleById(scales, section?.scaleId);
            const sectionIndex = partIndex - 1;
            return (
              <Card
                key={section?.id ?? "none"}
                padded={false}
                title={section ? `${sectionIndex + 1}. bölüm · ${section.titleTr}` : sections.length ? "Bölümsüz sorular (ilk sayfa)" : undefined}
                description={section?.descriptionTr ?? undefined}
                actions={
                  section && (
                    <div className="flex shrink-0 items-center gap-1">
                      <Badge>{scale.name} ölçeği</Badge>
                      <SectionMove id={section.id} direction="up" disabled={sectionIndex === 0} />
                      <SectionMove id={section.id} direction="down" disabled={sectionIndex === sections.length - 1} />
                      <ActionForm action={deleteSection}>
                        <input type="hidden" name="id" value={section.id} />
                        <SubmitButton
                          tone="ghost"
                          size="sm"
                          confirm={`“${section.titleTr}” bölümü silinsin mi? ${own.length ? `İçindeki ${own.length} soru silinmez, bölümsüz kısma taşınır.` : ""}`}
                        >
                          <Trash2 className="size-4" />
                          <span className="sr-only">Bölümü sil</span>
                        </SubmitButton>
                      </ActionForm>
                    </div>
                  )
                }
              >
                {section && (
                  <details className="border-b border-line px-5 py-3 sm:px-6">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
                      <Pencil className="size-3.5" /> Bölümü düzenle
                    </summary>
                    <ActionForm key={`${section.id}-${section.updatedAt.getTime()}`} action={updateSection}>
                      <input type="hidden" name="id" value={section.id} />
                      <SectionFields scaleOptions={scaleOptions} section={section} />
                      <SubmitButton tone="navy" className="mt-4">
                        Kaydet
                      </SubmitButton>
                    </ActionForm>
                  </details>
                )}
                {own.length === 0 ? (
                  <div className="p-5 sm:p-6">
                    <EmptyState>Bu bölümde soru yok. “Yeni soru” ile eklerken bölümü seçin.</EmptyState>
                  </div>
                ) : (
                  <ol className="divide-y divide-line">
                    {own.map((raw, index) => {
                      const question = byId.get(raw.id)!;
                      return (
                        <QuestionRow
                          key={question.id}
                          question={question}
                          parent={question.showIf ? (byId.get(question.showIf.questionId) ?? null) : null}
                          dependents={dependentCount.get(question.id) ?? 0}
                          points={scale.points.length}
                          first={index === 0}
                          last={index === own.length - 1}
                          candidates={editableQuestions}
                          sections={formSections}
                        />
                      );
                    })}
                  </ol>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function QuestionRow({
  question,
  parent,
  dependents,
  points,
  first,
  last,
  candidates,
  sections,
}: {
  question: EditableQuestion;
  parent: EditableQuestion | null;
  dependents: number;
  points: number;
  first: boolean;
  last: boolean;
  candidates: EditableQuestion[];
  sections: FormSection[];
}) {
  const typeLabel =
    question.type === "RATING" ? `${points}’li puan` : question.type === "TEXT" ? "Yazılı cevap" : question.singleChoice ? "Tek seçim" : "Çoklu seçim";
  const deleteConfirm = dependents
    ? `Bu soruya bağlı ${dependents} koşullu soru var; bu soru ancak onların koşulu kaldırıldıktan sonra silinebilir.`
    : "Soru silinsin mi? Önceki yanıtlar korunur.";

  return (
    <li className="px-5 py-4 sm:px-6">
      <div className="flex items-start gap-4">
        <span className="mt-0.5 w-6 shrink-0 text-lg font-black tabular-nums text-brand">{question.number}</span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-ink">{question.textTr}</p>
          <p className="mt-0.5 text-sm text-muted">{question.textEn}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={question.type === "TEXT" ? "gray" : "navy"}>
              {typeLabel}
              {question.type === "CHOICE" && ` · ${question.options.length} seçenek`}
            </Badge>
            {question.type === "CHOICE" && question.allowOther && <Badge>“Diğer” alanı var</Badge>}
            <Badge tone={question.required ? "red" : "gray"}>{question.required ? "Zorunlu" : "İsteğe bağlı"}</Badge>
            {question.showIf && parent && (
              <Badge tone="amber">
                <span className="inline-flex items-center gap-1">
                  <CornerDownRight className="size-3" />
                  {conditionSummary(question.showIf, parent, parent.number)}
                </span>
              </Badge>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <MoveButton id={question.id} direction="up" disabled={first} />
          <MoveButton id={question.id} direction="down" disabled={last} />
          <ActionForm action={duplicateQuestion}>
            <input type="hidden" name="id" value={question.id} />
            <SubmitButton tone="ghost" size="sm" className="size-8 p-0!">
              <CopyPlus className="size-4" />
              <span className="sr-only">Kopyala</span>
            </SubmitButton>
          </ActionForm>
          <ActionForm action={deleteQuestion}>
            <input type="hidden" name="id" value={question.id} />
            <SubmitButton tone="ghost" size="sm" confirm={deleteConfirm}>
              <Trash2 className="size-4" />
              <span className="sr-only">Sil</span>
            </SubmitButton>
          </ActionForm>
        </div>
      </div>
      <details className="ml-10 mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
          <Pencil className="size-3.5" /> Düzenle
        </summary>
        <QuestionForm
          // Drawn anew once saved, so the form shows the stored question.
          key={JSON.stringify(question)}
          action={updateQuestion}
          question={question}
          candidates={candidates}
          sections={sections}
          submit="Kaydet"
        />
      </details>
    </li>
  );
}

function SectionFields({ scaleOptions, section }: { scaleOptions: { value: string; label: string; hint?: string }[]; section?: Section }) {
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <Field label="Başlık (TR)">
        <input name="titleTr" required defaultValue={section?.titleTr} placeholder="Ders İçeriğinin Değerlendirilmesi" className={inputClass} />
      </Field>
      <Field label="Başlık (EN)" hint="Boş bırakılırsa Türkçesi kullanılır.">
        <input name="titleEn" defaultValue={section?.titleEn} placeholder="Evaluation of the Course Content" className={inputClass} />
      </Field>
      <Field label="Açıklama (TR, isteğe bağlı)">
        <textarea name="descriptionTr" rows={2} defaultValue={section?.descriptionTr ?? ""} className={inputClass} />
      </Field>
      <Field label="Açıklama (EN, isteğe bağlı)">
        <textarea name="descriptionEn" rows={2} defaultValue={section?.descriptionEn ?? ""} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">Puan ölçeği</span>
        <Select label="Puan ölçeği" name="scaleId" options={scaleOptions} defaultValue={section?.scaleId ?? ""} className="mt-1.5" />
        <p className="mt-1 text-xs text-muted">Yeni ölçek “Puan ölçekleri” düğmesinden eklenir; bütün anketlerde kullanılabilir.</p>
      </div>
    </div>
  );
}

// Saved scales, each editable; a new one at the end. The built-in scale is shown, not edited.
function ScaleLibrary({ scales, usage }: { scales: Scale[]; usage: Map<string, number> }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        Ölçekler bütün anketlerde ortaktır; bir bölüm için seçilir. Hazır ölçek: <strong className="text-ink">{DEFAULT_SCALE.name}</strong> (
        {DEFAULT_SCALE.points.map((p) => p.tr).join(" · ")}).
      </p>
      <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
        {scales.map((scale) => (
          <li key={scale.id} className="px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-ink">
                  {scale.name} <span className="font-medium text-muted">· {scale.points.length} puan</span>
                  {usage.get(scale.id) ? <span className="font-medium text-muted"> · bu ankette {usage.get(scale.id)} bölümde</span> : null}
                </p>
                <p className="mt-0.5 text-sm text-muted">{scale.points.map((p, i) => `${i + 1} ${p.tr}`).join(" · ")}</p>
              </div>
              <ActionForm action={deleteScale}>
                <input type="hidden" name="id" value={scale.id} />
                <SubmitButton tone="ghost" size="sm" confirm={`“${scale.name}” ölçeği silinsin mi?`}>
                  <Trash2 className="size-4" />
                  <span className="sr-only">Ölçeği sil</span>
                </SubmitButton>
              </ActionForm>
            </div>
            <details className="mt-1">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
                <Pencil className="size-3.5" /> Düzenle
              </summary>
              <ScaleForm key={JSON.stringify(scale)} action={updateScale} scale={scale} submit="Kaydet" />
            </details>
          </li>
        ))}
      </ul>
      <details open={scales.length === 0}>
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
          <Plus className="size-4" /> Yeni ölçek
        </summary>
        <ScaleForm action={createScale} submit="Ölçeği ekle" />
      </details>
    </div>
  );
}

function SectionMove({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  const Icon = direction === "up" ? ArrowUp : ArrowDown;
  if (disabled) return null;
  return (
    <ActionForm action={moveSection}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <SubmitButton tone="ghost" size="sm" className="size-8 p-0!">
        <Icon className="size-4" />
        <span className="sr-only">{direction === "up" ? "Bölümü yukarı taşı" : "Bölümü aşağı taşı"}</span>
      </SubmitButton>
    </ActionForm>
  );
}

function MoveButton({ id, direction, disabled }: { id: string; direction: "up" | "down"; disabled: boolean }) {
  const Icon = direction === "up" ? ArrowUp : ArrowDown;
  return (
    <ActionForm action={moveQuestion}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      {disabled ? (
        <span aria-hidden className="grid size-8 place-items-center text-muted opacity-30">
          <Icon className="size-4" />
        </span>
      ) : (
        <SubmitButton tone="ghost" size="sm" className="size-8 p-0!">
          <Icon className="size-4" />
          <span className="sr-only">{direction === "up" ? "Yukarı taşı" : "Aşağı taşı"}</span>
        </SubmitButton>
      )}
    </ActionForm>
  );
}
