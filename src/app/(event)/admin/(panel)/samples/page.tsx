import { notFound } from "next/navigation";
import { Copy, ListChecks, Trash2 } from "lucide-react";
import { isSuper } from "@/lib/access";
import { editionLabel } from "@/lib/editions";
import { copyOptionsOf, eventForms } from "@/lib/adminEvents";
import { Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import Select from "@/components/admin/Select";
import { createEvent, deleteEvent, openOverview } from "@/app/(event)/admin/actions";

export const metadata = { title: "Örnek Anketler" };

// The sample surveys every admin may copy from when opening a course survey. Superadmins only:
// add one by copying any survey, open its surveys to edit them, remove it.
export default async function SamplesPage() {
  const forms = await eventForms();
  if (!isSuper(forms.viewer) || !forms.samples) notFound();
  const samples = forms.all.filter((event) => event.departmentId === forms.samples);
  const sources = forms.all
    .filter((event) => event.template === "EVENT" && event.departmentId !== forms.samples)
    .flatMap((event) => copyOptionsOf(event, forms.boxName(event.departmentId), event.surveyOnly === true));

  return (
    <>
      <PageHeader title="Örnek Anketler" />

      {samples.length > 0 && (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {samples.map((sample) => (
              <li key={sample.id} className="space-y-3 px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-extrabold text-ink">{sample.name}</span>
                  <ActionForm action={deleteEvent}>
                    <input type="hidden" name="id" value={sample.id} />
                    <SubmitButton tone="danger" size="sm" confirm={`${sample.name} örneklerden silinsin mi?`}>
                      <Trash2 className="size-4" /> Sil
                    </SubmitButton>
                  </ActionForm>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sample.editions.map((edition) => (
                    <ActionForm key={edition.id} action={openOverview}>
                      <input type="hidden" name="id" value={edition.id} />
                      <input type="hidden" name="to" value="questions" />
                      <SubmitButton tone="outline" size="sm">
                        <ListChecks className="size-4" /> {edition.label || editionLabel({ ...edition, event: sample })}
                      </SubmitButton>
                    </ActionForm>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Örnek ekle" actions={<Copy className="size-5 text-brand" />}>
        <ActionForm action={createEvent} className="space-y-4">
          <input type="hidden" name="departmentId" value={forms.samples} />
          <input type="hidden" name="prefix" value="ORNEK" />
          <input type="hidden" name="year" value={new Date().getFullYear()} />
          {["copyTexts", "copyQuestions", "copySurvey", "copyParticipants"].map((name) => (
            <input key={name} type="hidden" name={name} value="on" />
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ad">
              <input name="name" required placeholder="Örnek Ders Anketi" className={inputClass} />
            </Field>
            <Field label="Şuradan kopyala">
              <Select
                name="copyFrom"
                label="Şuradan kopyala"
                defaultValue={sources[0]?.value}
                options={sources}
                searchable
                searchPlaceholder="Ders veya anket ara…"
              />
            </Field>
          </div>
          <SubmitButton>
            <Copy className="size-4" /> Örneği ekle
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
