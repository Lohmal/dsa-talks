"use client";

import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { prefixOf, slugify } from "@/lib/slug";
import { ActionForm, SubmitButton, type FormAction } from "./forms";
import { Field, inputClass } from "./ui";
import Select, { type SelectOption } from "./Select";
import AccessFields, { type Person } from "./AccessFields";

// dimmed: a box the superadmin chose not to see (access.ts shownTo).
export type BoxChoice = { id: string; name: string; kind: "EVENTS" | "COURSES" | "SAMPLES"; dimmed?: boolean };

// defaultFor: the sample picked at first when this kind of box is chosen.
export type CopySourceOption = SelectOption & {
  surveyOnly?: boolean;
  multiSurvey?: boolean;
  defaultFor?: "EVENTS" | "COURSES";
};

const sectionClass = "group min-w-0 rounded-2xl ring-1 ring-line";
const summaryClass =
  "flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-bold text-ink [&::-webkit-details-marker]:hidden";

// Form for creating a new event or course, optionally cloning all surveys, texts, questions
// (including conditional follow-ups) and participant settings from an existing event/course.
// boxes: where the admin may open something; members: the admins of each box ("Kimler görebilir").
export default function NewEventForm({
  action,
  defaultYear,
  copyOptions,
  boxes,
  members,
  defaultBox,
}: {
  action: FormAction;
  defaultYear: number;
  copyOptions: CopySourceOption[];
  boxes: BoxChoice[];
  members: Record<string, Person[]>;
  defaultBox?: string;
}) {
  const firstBox = boxes.find((b) => b.id === defaultBox) ?? boxes.find((b) => !b.dimmed) ?? boxes[0];
  const sampleFor = (kind?: BoxChoice["kind"]) =>
    copyOptions.find((o) => o.defaultFor === (kind === "EVENTS" ? "EVENTS" : "COURSES"))?.value ?? "";
  const [copyFrom, setCopyFrom] = useState(() => sampleFor(firstBox?.kind));
  const [surveyOnly, setSurveyOnly] = useState(false);
  const [copyParticipants, setCopyParticipants] = useState(true);
  const [boxId, setBoxId] = useState(firstBox?.id ?? "");
  // The address and prefix follow the name until they are typed by hand.
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const [prefix, setPrefix] = useState<string | null>(null);
  const [year, setYear] = useState(String(defaultYear));
  const shownSlug = slug ?? slugify(name);
  const shownPrefix = prefix ?? prefixOf(name);

  const box = boxes.find((b) => b.id === boxId);
  const selected = copyOptions.find((o) => o.value === copyFrom);
  const copying = copyFrom !== "";
  // Course and sample boxes hold surveys only; several surveys in one year need survey-only too.
  const mustBeSurveyOnly = selected?.multiSurvey === true || (box !== undefined && box.kind !== "EVENTS");
  // The words follow what is being opened: a course survey (a course box), or an event (the events
  // box, with or without its own page; the samples box holds both).
  const course = box?.kind === "COURSES";
  const eventsBox = boxes.some((b) => b.kind === "EVENTS");

  const onCopyChange = (next: string) => {
    setCopyFrom(next);
    const option = copyOptions.find((o) => o.value === next);
    if (option?.surveyOnly || option?.multiSurvey) setSurveyOnly(true);
  };

  return (
    <ActionForm action={action} className="space-y-4">
      {boxes.length > 1 ? (
        <Field label="Bölüm" hint={`${eventsBox ? "Etkinlik veya ders" : "Ders"} bu bölümde durur; bölümün adminleri görür.`}>
          <Select
            name="departmentId"
            label="Bölüm"
            value={boxId}
            onChange={(id) => {
              // Asked on choosing, not on saving: what is made there stays out of their lists.
              const chosen = boxes.find((b) => b.id === id);
              if (
                chosen?.dimmed &&
                !window.confirm(
                  `“${chosen.name}” bölümünü görmek istemediğinizi seçmiştiniz; burada oluşturulan ${course ? "ders" : "etkinlik"} listelerinizde görünmez. Yine de bu bölüm seçilsin mi?`,
                )
              ) {
                return;
              }
              setBoxId(id);
              onCopyChange(sampleFor(chosen?.kind));
            }}
            options={boxes.map((b) => ({
              value: b.id,
              label: b.name,
              hint: b.kind === "EVENTS" ? "Etkinlikler" : b.kind === "SAMPLES" ? "Örnekler" : "Ders anketleri",
              dim: b.dimmed,
            }))}
          />
        </Field>
      ) : (
        <input type="hidden" name="departmentId" value={boxId} />
      )}
      <Field label="Ad">
        <input
          name="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="DSA102 – Veri Yapıları"
          className={inputClass}
        />
      </Field>
      <details className={sectionClass}>
        <summary className={summaryClass}>
          <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90" />
          <span className="min-w-0 truncate">
            Gelişmiş
            <span className="ml-2 font-medium text-muted">
              {box?.kind === "EVENTS" && !surveyOnly ? "/etkinlikler/" : "/anketler/"}
              {shownSlug || "…"} · önek {shownPrefix || "…"} · {year}
            </span>
          </span>
        </summary>
        <div className="grid gap-4 px-4 pb-4 sm:grid-cols-3">
          <Field label="Kısa ad (adres)" hint="Addan kendiliğinden oluşur.">
            <input name="slug" value={shownSlug} onChange={(e) => setSlug(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Sertifika öneki" hint="2–8 harf veya rakam.">
            <input name="prefix" value={shownPrefix} onChange={(e) => setPrefix(e.target.value.toUpperCase())} className={inputClass} />
          </Field>
          <Field label="İlk yıl">
            <input name="year" type="number" value={year} onChange={(e) => setYear(e.target.value)} className={inputClass} />
          </Field>
        </div>
      </details>

      {copyOptions.length > 1 && (
        <div className="rounded-2xl bg-surface p-4 ring-1 ring-line">
          <Field
            label={course ? "Şu dersten veya örnek anketten kopyala (isteğe bağlı)" : "Şu etkinlikten kopyala (isteğe bağlı)"}
            hint={
              course
                ? "Başka bir dersin tüm anketlerini (ör. Dönem İçi + Dönem Sonu + AKTS) veya tek bir anketi yeni derse kopyalayabilirsiniz."
                : "Başka bir etkinliğin metinlerini, anket sorularını ve kurullarını yeni etkinliğe kopyalayabilirsiniz."
            }
          >
            <Select
              name="copyFrom"
              label="Kopyalanacak kaynak"
              options={copyOptions}
              value={copyFrom}
              onChange={onCopyChange}
              searchable
              searchPlaceholder={course ? "Ders veya anket ara…" : "Etkinlik ara…"}
            />
          </Field>

          {copying && (
            <fieldset className="mt-4 min-w-0 grid gap-2 sm:grid-cols-2">
              <legend className="mb-2 text-xs font-extrabold uppercase tracking-wider text-muted">Kopyalanacaklar</legend>
              <label className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                <input type="checkbox" name="copyTexts" defaultChecked className="size-4 accent-brand" />
                Metinler ve başlıklar ({course ? "ders" : "etkinlik"} adı yeni adla güncellenir)
              </label>
              <label className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                <input type="checkbox" name="copyQuestions" defaultChecked className="size-4 accent-brand" />
                Anket soruları (koşullu sorular dahil)
              </label>
              <label className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                <input type="checkbox" name="copySurvey" defaultChecked className="size-4 accent-brand" />
                Anket bilgileri (dönem, görünür satırlar)
              </label>
              <label className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                <input
                  type="checkbox"
                  name="copyParticipants"
                  checked={copyParticipants}
                  onChange={(e) => setCopyParticipants(e.target.checked)}
                  className="size-4 accent-brand"
                />
                Katılımcı ve sertifika ayarları (anonimlik, e-posta uzantıları)
              </label>
              {!course && !surveyOnly && (
                <label className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                  <input type="checkbox" name="copyCommittees" defaultChecked className="size-4 accent-brand" />
                  Kurullar
                </label>
              )}
            </fieldset>
          )}
        </div>
      )}

      {/* A course box always holds surveys only, so the choice is shown for the events box alone. */}
      {mustBeSurveyOnly && <input type="hidden" name="surveyOnly" value="on" />}
      {box?.kind === "EVENTS" && (
        <label className="flex w-fit items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line">
          <input
            type="checkbox"
            name={mustBeSurveyOnly ? undefined : "surveyOnly"}
            checked={surveyOnly || mustBeSurveyOnly}
            disabled={mustBeSurveyOnly}
            onChange={(e) => setSurveyOnly(e.target.checked)}
            className="size-4 accent-brand"
          />
          Yalnızca anket (sitede sayfası olmasın)
        </label>
      )}

      <details className={sectionClass}>
        <summary className={summaryClass}>
          <ChevronRight className="size-4 shrink-0 text-muted transition-transform group-open:rotate-90" />
          Erişim ve katılımcılar
          <span className="font-medium text-muted">(isteğe bağlı; sonradan da değişir)</span>
        </summary>
        <div className="space-y-4 px-4 pb-4">
          <AccessFields key={boxId} people={members[boxId] ?? []} />

          {(!copying || !copyParticipants) && (
            <fieldset className="min-w-0 space-y-3 rounded-2xl p-4 ring-1 ring-line">
              <legend className="px-1 text-xs font-extrabold uppercase tracking-wider text-muted">Katılımcılar</legend>
              <Field
                label="Kabul edilen e-posta uzantıları"
                hint="Boş bırakılırsa her adres kabul edilir. Birden fazlasını virgülle ayırın, örn. ogr.atu.edu.tr, atu.edu.tr"
              >
                <input name="emailDomains" placeholder="ogr.atu.edu.tr, atu.edu.tr" className={inputClass} />
              </Field>
              <label className="flex items-start gap-3 rounded-xl px-3 py-3 text-sm ring-1 ring-line">
                <input type="checkbox" name="anonymous" className="mt-0.5 size-4 accent-brand" />
                <span>
                  <span className="block font-bold text-ink">Anonim anket</span>
                  <span className="block text-muted">
                    Ad soyad sorulmaz; e-posta geri çözülemeyecek biçimde saklanır, kimin hangi yanıtı verdiği görünmez.
                    Sertifika verilemez.
                  </span>
                </span>
              </label>
              <p className="text-xs text-muted">Bu ayarlar ilk yıl için geçerlidir; sonra Anket Ayarları → Katılımcılar’dan değiştirilebilir.</p>
            </fieldset>
          )}
        </div>
      </details>

      <SubmitButton>
        <Plus className="size-4" /> {copying ? "Kopyalayarak oluştur" : box?.kind === "EVENTS" ? "Etkinliği oluştur" : "Anketi oluştur"}
      </SubmitButton>
    </ActionForm>
  );
}
