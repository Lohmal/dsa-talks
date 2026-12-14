import Link from "next/link";
import { CalendarPlus, ChevronDown, ExternalLink, Pencil, Star, Trash2, Users } from "lucide-react";
import { db } from "@/lib/db";
import { canDeleteEvent } from "@/lib/access";
import { editionLabel, editionPath, surveyPath } from "@/lib/editions";
import { copyOptionsOf, eventForms, newEventCopyOptions } from "@/lib/adminEvents";
import { Badge, Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import Select, { type SelectOption } from "@/components/admin/Select";
import NewEventForm from "@/components/admin/NewEventForm";
import AccessFields from "@/components/admin/AccessFields";
import {
  createEdition,
  createEvent,
  deleteEdition,
  deleteEvent,
  makeCurrentYear,
  renameEdition,
  setEditionAccess,
  updateEvent,
} from "@/app/(event)/admin/actions";

export const metadata = { title: "Etkinlikler ve Yıllar" };

// The events and years the admin sees, under their boxes: open a new year (or, for survey-only
// courses, more surveys in the same year), choose the current year, say who sees each year,
// edit the event, add a new event.
export default async function EventsPage({ searchParams }: PageProps<"/admin/events">) {
  const [forms, params] = await Promise.all([eventForms(), searchParams]);
  const { viewer, visible: events, all, boxes, members, samples } = forms;
  const counts = await db.response.groupBy({ by: ["editionId"], _count: { _all: true } });
  const responsesOf = (id: string) => counts.find((c) => c.editionId === id)?._count._all ?? 0;
  const nextYear = new Date().getFullYear() + 1;
  const kindOf = (event: { departmentId?: string | null }) => boxes.find((box) => box.id === event.departmentId)?.kind;
  // "Ders Anketleri" only for someone who sees no event of the events box (courses and samples only).
  const surveysOnly = !events.some((event) => kindOf(event) === "EVENTS");
  const eventsAllowed = forms.creatable.some((box) => box.kind === "EVENTS");
  const peopleOf = (event: (typeof events)[number]) => members[event.departmentId ?? ""] ?? [];
  const boxChoices = (event: (typeof events)[number]) =>
    boxes.filter((box) => box.id === event.departmentId || forms.creatable.some((c) => c.id === box.id));

  // Copy choices inside an event card: its own years first, then the other events of the same
  // template it may copy from (samples included), under their boxes.
  const copyOptionsFor = (target: (typeof events)[number]): SelectOption[] => [
    ...copyOptionsOf(target, target.surveyOnly && kindOf(target) === "COURSES" ? "Bu ders" : "Bu etkinlik", target.surveyOnly === true),
    ...forms.sources
      .filter((other) => other.id !== target.id && other.template === target.template)
      .sort((a, b) => Number(b.departmentId === samples) - Number(a.departmentId === samples))
      .flatMap((other) =>
        copyOptionsOf(other, forms.boxName(other.departmentId), target.surveyOnly === true, other.departmentId === samples),
      ),
  ];

  const eventBody = (event: (typeof events)[number]) => {
    const latest = event.editions[0];
    // isCourse: survey-only (its surveys live at /anketler); course: one of a course box, for the words.
    const isCourse = event.surveyOnly === true;
    const course = isCourse && kindOf(event) === "COURSES";
    const eventResponses = event.editions.reduce((sum, edition) => sum + responsesOf(edition.id), 0);
    const sameYearCount = (year: number) => event.editions.filter((e) => e.year === year).length;

    return (
      <>
        <ul className="divide-y divide-line rounded-2xl ring-1 ring-line">
          {event.editions.map((edition) => {
            const full = { ...edition, event };
            const current = edition.year === event.currentYear;
            const responses = responsesOf(edition.id);
            const path = isCourse ? (surveyPath(full) ?? "/") : editionPath(full);
            const yearCount = sameYearCount(edition.year);
            const canDelete = !current || yearCount > 1;
            const primaryNote =
              !edition.surveySlug && yearCount > 1
                ? ` Not: ${path} adresi silindikten sonra bu yılın kalan ilk anketini açar.`
                : "";
            const deleteConfirm =
              responses > 0
                ? `${editionLabel(full)} içinde ${responses} yanıt var! Yanıtları, metinleri ve soruları kalıcı olarak silinir (verilmiş sertifikalar artık doğrulanamaz).${primaryNote} Silinsin mi?`
                : `${editionLabel(full)} silinsin mi? Metinleri ve soruları da silinir.${primaryNote}`;
            return (
              <li key={edition.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-lg font-extrabold text-ink">
                        {edition.year}
                        {edition.label && <span className="font-bold text-ink/80"> · {edition.label}</span>}
                      </span>
                      {current && <Badge tone="green">Güncel</Badge>}
                      {isCourse && <Badge tone={edition.isOpen ? "green" : "gray"}>{edition.isOpen ? "Açık" : "Kapalı"}</Badge>}
                      <span className="text-sm text-muted">{responses} yanıt</span>
                    </div>
                    {isCourse && <p className="mt-0.5 truncate font-mono text-xs text-muted">{path}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={path}
                      target="_blank"
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line hover:ring-ink/30"
                    >
                      <ExternalLink className="size-4" /> {isCourse ? "Anketi" : "Sayfası"}
                    </Link>
                    {!current && (
                      <ActionForm action={makeCurrentYear}>
                        <input type="hidden" name="id" value={edition.id} />
                        <SubmitButton tone="outline" size="sm">
                          <Star className="size-4" /> Güncel yap
                        </SubmitButton>
                      </ActionForm>
                    )}
                    {canDelete && (
                      <ActionForm action={deleteEdition}>
                        <input type="hidden" name="id" value={edition.id} />
                        <SubmitButton tone="danger" size="sm" confirm={deleteConfirm}>
                          <Trash2 className="size-4" /> Sil
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </div>
                </div>
                {isCourse && (
                  <details className="mt-2">
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-bold text-muted hover:text-ink">
                      <Pencil className="size-3" /> Anket adını düzenle
                    </summary>
                    <ActionForm action={renameEdition} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={edition.id} />
                      <Field label="Anket adı" hint="Panelde, QR adında ve karşılaştırmada görünür (örn. Ara Dönem, Dönem Sonu).">
                        <input
                          name="label"
                          defaultValue={edition.label ?? ""}
                          placeholder="Örn. Ara Dönem"
                          className={`${inputClass} sm:w-72`}
                        />
                      </Field>
                      <SubmitButton tone="navy" size="sm">
                        Kaydet
                      </SubmitButton>
                    </ActionForm>
                  </details>
                )}
                <details className="mt-2">
                  <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-bold text-muted hover:text-ink">
                    <Users className="size-3" /> Kimler görebilir
                    {edition.accessSelected ? " · yalnızca seçilenler" : edition.accessUserIds.length > 0 ? ` · ${edition.accessUserIds.length} kişi hariç` : ""}
                  </summary>
                  <ActionForm action={setEditionAccess} className="mt-2 space-y-3">
                    <input type="hidden" name="id" value={edition.id} />
                    <AccessFields
                      key={`${edition.accessSelected === true}:${edition.accessUserIds.join(",")}`}
                      people={peopleOf(event)}
                      selected={edition.accessSelected === true}
                      ids={edition.accessUserIds}
                    />
                    <SubmitButton tone="navy" size="sm">
                      Kaydet
                    </SubmitButton>
                  </ActionForm>
                </details>
              </li>
            );
          })}
        </ul>

        {latest && (
          <details className="mt-5 rounded-2xl ring-1 ring-line">
            <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 font-bold text-ink">
              <CalendarPlus className="size-4 text-brand" /> {isCourse ? "Yeni anket ekle (aynı yıl veya yeni yıl)" : "Yeni yıl aç"}
            </summary>
            <ActionForm action={createEdition} className="space-y-4 border-t border-line p-4">
              <input type="hidden" name="targetEventId" value={event.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Yıl"
                  hint={isCourse ? "Aynı yılda ikinci anket için mevcut yılı bırakabilir veya yeni bir yıl yazabilirsiniz." : undefined}
                >
                  <input
                    name="year"
                    type="number"
                    defaultValue={isCourse ? event.currentYear : Math.max(nextYear, latest.year + 1)}
                    className={inputClass}
                  />
                </Field>
                <Field
                  label={course ? "Şu anketten veya dersten kopyala" : isCourse ? "Şu anketten veya etkinlikten kopyala" : "Şu yıldan veya etkinlikten kopyala"}
                  hint={
                    isCourse
                      ? `Başka bir ${course ? "dersin" : "etkinliğin"} tek bir anketini ya da o yılın tüm anketlerini birden kopyalayabilirsiniz.`
                      : undefined
                  }
                >
                  <Select
                    name="sourceId"
                    label={course ? "Şu anketten veya dersten kopyala" : isCourse ? "Şu anketten veya etkinlikten kopyala" : "Şu yıldan veya etkinlikten kopyala"}
                    defaultValue={latest.id}
                    options={copyOptionsFor(event)}
                    searchable
                    searchPlaceholder={course ? "Ders veya anket ara…" : "Etkinlik veya anket ara…"}
                  />
                </Field>
                {isCourse && (
                  <>
                    <Field
                      label="Anket adı"
                      hint="Panelde, sekme başlığında ve QR dosyasında görünür (tüm yıl kopyalanıyorsa boş bırakabilirsiniz)."
                    >
                      <input name="label" placeholder="Dönem Sonu" className={inputClass} />
                    </Field>
                    <Field
                      label="Kısa adres (isteğe bağlı)"
                      hint={`${isCourse ? `/anketler/${event.slug}` : `/etkinlikler/${event.slug}/anket`}/kisa-ad — boş bırakılırsa anket adından veya kaynaktan otomatik oluşur.`}
                    >
                      <input name="surveySlug" placeholder="donem-sonu" className={inputClass} />
                    </Field>
                  </>
                )}
              </div>
              <AccessFields
                people={peopleOf(event)}
                selected={latest.accessSelected === true}
                ids={latest.accessUserIds}
                note={`Liste ${editionLabel({ ...latest, event })} kaydından alındı; değiştirebilirsiniz.`}
              />
              <fieldset className="min-w-0 grid gap-2 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-bold text-ink">
                  {isCourse ? "Kopyalanacaklar (kopya yeni ankete aittir)" : "Kopyalanacaklar (kopya yeni yıla aittir)"}
                </legend>
                {(isCourse
                  ? [
                      { name: "texts", label: "Metinler ve başlıklar", on: true },
                      { name: "questions", label: "Anket soruları", on: true },
                      { name: "survey", label: `Anket bilgileri (${course ? "ders" : "etkinlik"} adı, görünür satırlar)`, on: true },
                      { name: "makeCurrent", label: "Bu yılı güncel yıl yap", on: false },
                    ]
                  : [
                      { name: "texts", label: "Metinler ve bilgiler", on: true },
                      { name: "committees", label: "Kurullar", on: true },
                      { name: "speakers", label: "Konuşmacılar", on: false },
                      { name: "questions", label: "Anket soruları", on: true },
                      { name: "survey", label: "Anket bilgileri (etkinlik adı, yer, sertifika logosu)", on: true },
                      { name: "makeCurrent", label: "Yeni yılı güncel yıl yap", on: true },
                    ]
                ).map((option) => (
                  <label key={option.name} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                    <input type="checkbox" name={option.name} defaultChecked={option.on} className="size-4 accent-brand" />
                    {option.label}
                  </label>
                ))}
              </fieldset>
              <p className="text-sm text-muted">
                {isCourse
                  ? "Yeni anket kendi metinlerine, sorularına, açık/kapalı durumuna, yanıtlarına ve ayrı QR koduna sahip olur. Kapalı başlar; Anket Ayarları’ndan açabilirsiniz."
                  : "Kopyalanmayan metinler sitenin kodundaki varsayılanlarla, konuşmacılar boş, sorular varsayılan sorularla başlar. Anket kapalı başlar."}
              </p>
              <SubmitButton tone="navy">
                <CalendarPlus className="size-4" /> {isCourse ? "Yeni anketi oluştur" : "Yeni yılı oluştur"}
              </SubmitButton>
            </ActionForm>
          </details>
        )}

        <details className="group/info mt-3 rounded-2xl ring-1 ring-line">
          <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-2 px-4 py-3 font-bold text-ink [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <Pencil className="size-4 text-brand" />
              {course ? "Ders bilgileri" : "Etkinlik bilgileri"}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-2.5 py-1 text-xs font-bold text-ink ring-1 ring-line transition-colors group-hover/info:ring-ink/30">
              Düzenle
              <ChevronDown className="size-3.5 text-muted transition-transform duration-200 group-open/info:rotate-180" />
            </span>
          </summary>
          <ActionForm action={updateEvent} className="space-y-4 border-t border-line p-4">
            <input type="hidden" name="id" value={event.id} />
            {course && <input type="hidden" name="surveyOnly" value="on" />}
            <div className={`grid gap-4 sm:grid-cols-2 ${course ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              <Field label={course ? "Ders adı" : "Ad"}>
                <input name="name" defaultValue={event.name} className={inputClass} />
              </Field>
              <Field label="Sertifika öneki" hint="Yeni sertifikalarda kullanılır; verilmiş numaralar değişmez.">
                <input name="prefix" defaultValue={event.certificatePrefix} className={inputClass} />
              </Field>
              <Field label="Sıra" hint={course ? "Paneldeki sıra." : "Etkinlikler sayfasındaki ve paneldeki sıra."}>
                <input name="order" type="number" defaultValue={event.order} className={inputClass} />
              </Field>
              {!course && (
                <label className="flex items-center gap-3 self-end rounded-xl px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line">
                  <input type="checkbox" name="surveyOnly" defaultChecked={isCourse} className="size-4 accent-brand" />
                  Yalnızca anket (sitede görünmesin)
                </label>
              )}
            </div>
            {boxChoices(event).length > 1 && (
              <Field
                label="Bölüm"
                hint={course ? "Dersi başka bir bölüme taşır; o bölümün adminleri görür." : "Etkinliği başka bir bölüme taşır; o bölümün adminleri görür."}
              >
                <Select
                  name="departmentId"
                  label="Bölüm"
                  defaultValue={event.departmentId ?? ""}
                  options={boxChoices(event).map((box) => ({ value: box.id, label: box.name }))}
                />
              </Field>
            )}
            <SubmitButton tone="navy">Kaydet</SubmitButton>
          </ActionForm>
        </details>

        {!["confdsa", "dsatalks"].includes(event.slug) && canDeleteEvent(viewer, event, all.find((e) => e.id === event.id)?.editions ?? []) && (
          <details className="mt-3 rounded-2xl ring-1 ring-red-200">
            <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 font-bold text-red-700">
              <Trash2 className="size-4" /> {course ? "Dersi sil" : "Etkinliği sil"}
            </summary>
            <ActionForm action={deleteEvent} className="space-y-4 border-t border-red-100 p-4">
              <input type="hidden" name="id" value={event.id} />
              <p className="text-sm text-muted">
                {eventResponses > 0
                  ? `Bütün ${course ? "anketleri" : "yılları"}, soruları ve ${eventResponses} yanıtıyla birlikte silinir. Verilmiş sertifikalar artık doğrulanamaz. Gerekirse önce Yanıtlar'dan dışa aktarın. Geri alınamaz.`
                  : `Bütün ${course ? "anketleri" : "yılları"}, metinleri ve sorularıyla birlikte silinir. Henüz yanıtı yok. Geri alınamaz.`}
              </p>
              {eventResponses > 0 && (
                <Field label={`Onaylamak için kısa adını yazın: ${event.slug}`}>
                  <input name="confirmSlug" autoComplete="off" className={inputClass} />
                </Field>
              )}
              <SubmitButton
                tone="danger"
                confirm={`${event.name} bütün ${course ? "anketleriyle" : "yıllarıyla"} silinsin mi? Bu geri alınamaz.`}
              >
                <Trash2 className="size-4" /> {course ? "Dersi sil" : "Etkinliği sil"}
              </SubmitButton>
            </ActionForm>
          </details>
        )}
      </>
    );
  };

  const eventCard = (event: (typeof events)[number]) => (
    <Card
      key={event.id}
      title={event.name}
      description={
        event.template === "CONFERENCE"
          ? "Konferans: sitenin ana sayfası ve sayfaları"
          : `Etkinlik sayfası: /etkinlikler/${event.slug}`
      }
      actions={<Badge tone="navy">Sertifika: {event.certificatePrefix}-YIL-XXXXXX</Badge>}
    >
      {eventBody(event)}
    </Card>
  );

  // Events first, then course boxes, samples last; a heading per box once there is more than one.
  const kindRank = { EVENTS: 0, COURSES: 1, SAMPLES: 2 } as const;
  const groups = boxes
    .filter((box) => box.id !== samples) // on their own page, /admin/samples
    .sort((a, b) => kindRank[a.kind] - kindRank[b.kind])
    .map((box) => ({ id: box.id, name: box.name, events: events.filter((event) => event.departmentId === box.id) }))
    .concat([{ id: "", name: "Bölümsüz", events: events.filter((event) => !boxes.some((box) => box.id === event.departmentId)) }])
    .filter((group) => group.events.length > 0);

  const courseList = (courses: typeof events) =>
    courses.map((event) => {
      const total = event.editions.reduce((sum, edition) => sum + responsesOf(edition.id), 0);
      const openCount = event.editions.filter((e) => e.isOpen).length;
      return (
        <details
          key={event.id}
          className="group/course overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-ink/5 transition-shadow hover:shadow-lg open:ring-ink/10"
        >
          <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 px-5 py-4 transition-colors group-open/course:border-b group-open/course:border-line group-open/course:bg-surface/40 sm:px-6 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block truncate font-extrabold text-ink">{event.name}</span>
              <span className="block text-sm text-muted">
                {event.editions.length} anket · güncel {event.currentYear}
                {openCount > 0 ? ` · ${openCount} açık` : ""} · {total} yanıt
              </span>
            </span>
            <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 group-open/course:rotate-180" />
          </summary>
          <div className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-muted">
                Yalnızca anket: /anketler/{event.slug} (sitede görünmez; aynı yılda birden fazla anket açılabilir)
              </p>
              <Badge tone="navy">Sertifika: {event.certificatePrefix}-YIL-XXXXXX</Badge>
            </div>
            {eventBody(event)}
          </div>
        </details>
      );
    });

  return (
    <>
      <PageHeader
        title={surveysOnly ? "Ders Anketleri" : "Etkinlikler ve Yıllar"}
        description={
          surveysOnly
            ? "Gördüğünüz ders anketleri. Aynı ders altında birden fazla bağımsız anket ve ayrı QR kod açılabilir."
            : "Her etkinliğin her yılı ayrı tutulur: metinler, konuşmacılar, kurullar, anket, yanıtlar ve sertifikalar. Ders anketlerinde aynı yıl altında birden fazla bağımsız anket ve ayrı QR kod açılabilir."
        }
      />

      {groups.map((group) => (
        <section key={group.id} className="space-y-3">
          {groups.length > 1 && (
            <h2 className="text-lg font-extrabold text-ink">{group.name}</h2>
          )}
          {group.events.filter((event) => !event.surveyOnly).map(eventCard)}
          {courseList(group.events.filter((event) => event.surveyOnly))}
        </section>
      ))}

      {forms.creatable.length > 0 && (
        <div id="yeni" className="scroll-mt-6">
          <Card
            // Someone who may open only courses is not told about the events page.
            title={eventsAllowed ? "Yeni etkinlik veya ders anketi" : "Yeni ders anketi"}
            description={
              eventsAllowed
                ? "Etkinlikler bölümünde açılan etkinlik tek sayfalık şablonla açılır (DSATalks gibi) ve /etkinlikler sayfasında listelenir; ders bölümlerinde açılan her şey ders anketidir ve /anketler/<ad> adresinde açılır. Örnek anketlerden veya mevcut bir dersin bütün anketlerini kopyalayarak da başlayabilirsiniz."
                : "Ders anketi /anketler/<ders-adı> adresinde açılır. Örnek anketlerden (Dönem İçi, Dönem Sonu, AKTS) ya da mevcut bir dersin bütün anketlerini tek seferde kopyalayarak başlayabilirsiniz."
            }
          >
            <NewEventForm
              action={createEvent}
              defaultYear={new Date().getFullYear()}
              copyOptions={newEventCopyOptions(forms)}
              boxes={forms.creatable}
              members={members}
              // The Bölümler page links here with the box to open something in.
              defaultBox={typeof params.box === "string" ? params.box : undefined}
            />
          </Card>
        </div>
      )}
    </>
  );
}
