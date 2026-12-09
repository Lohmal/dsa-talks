import { ArrowDown, ArrowUp, CopyPlus, CornerDownRight, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { adminEdition, editionLabel } from "@/lib/editions";
import type { Question } from "@prisma/client";
import { getQuestions } from "@/lib/survey";
import { conditionSummary, normalizeCondition } from "@/lib/conditions";
import { Badge, Card, EmptyState, PageHeader, buttonClass } from "@/components/admin/ui";
import Select from "@/components/admin/Select";
import PanelButtons from "@/components/admin/PanelButtons";
import { copyOptionsOf, eventForms } from "@/lib/adminEvents";
import QuestionForm, { type EditableQuestion } from "@/components/admin/QuestionForm";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import {
  createQuestion,
  deleteQuestion,
  duplicateQuestion,
  importQuestions,
  moveQuestion,
  updateQuestion,
} from "@/app/(event)/admin/actions";

export const metadata = { title: "Sorular" };

// Only the fields the form needs, as plain data for the client component.
const editable = (q: Question, number: number): EditableQuestion => ({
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
});

export default async function QuestionsPage({ searchParams }: PageProps<"/admin/questions">) {
  await requireAdmin();
  const [edition, forms, params] = await Promise.all([adminEdition(), eventForms(), searchParams]);
  const questions = await getQuestions(edition.id);
  // "Başka anketten soru al": any survey the admin sees, or a sample; its questions once chosen.
  const sources = forms.sources
    .filter((event) => event.template === "EVENT")
    .flatMap((event) => copyOptionsOf(event, forms.boxName(event.departmentId), false, event.departmentId === forms.samples))
    .filter((option) => option.value !== edition.id);
  const from = sources.find((option) => option.value === params.from)?.value;
  const fromQuestions = from ? await getQuestions(from) : [];
  const editableQuestions = questions.map((q, index) => editable(q, index + 1));
  const byId = new Map(editableQuestions.map((q) => [q.id, q]));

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
              <QuestionForm action={createQuestion} candidates={editableQuestions} submit="Soruyu ekle" />
            ),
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

      <Card padded={false}>
        {questions.length === 0 ? (
          <div className="p-6">
            <EmptyState>Henüz soru yok. Yukarıdan yeni soru yazın ya da başka bir anketten alın.</EmptyState>
          </div>
        ) : (
          <ol className="divide-y divide-line">
            {editableQuestions.map((question, index) => {
              const parent = question.showIf ? byId.get(question.showIf.questionId) : null;
              const children = dependentCount.get(question.id) ?? 0;
              const typeLabel =
                question.type === "RATING"
                  ? "5’li puan"
                  : question.type === "TEXT"
                    ? "Yazılı cevap"
                    : question.singleChoice
                      ? "Tek seçim"
                      : "Çoklu seçim";
              const deleteConfirm = children
                ? `Bu soruya bağlı ${children} koşullu soru var; bu soru ancak onların koşulu kaldırıldıktan sonra silinebilir.`
                : "Soru silinsin mi? Önceki yanıtlar korunur.";

              return (
                <li key={question.id} className="px-5 py-4 sm:px-6">
                  <div className="flex items-start gap-4">
                    <span className="mt-0.5 w-6 shrink-0 text-lg font-black tabular-nums text-brand">{index + 1}</span>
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
                      <MoveButton id={question.id} direction="up" disabled={index === 0} />
                      <MoveButton id={question.id} direction="down" disabled={index === questions.length - 1} />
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
                      candidates={editableQuestions}
                      submit="Kaydet"
                    />
                  </details>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </>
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
