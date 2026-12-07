import Link from "next/link";
import { CalendarPlus, ChevronDown, ExternalLink, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { editionLabel, editionPath, listEvents, surveyPath } from "@/lib/editions";
import { Badge, Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import Select from "@/components/admin/Select";
import {
  createEdition,
  createEvent,
  deleteEdition,
  deleteEvent,
  makeCurrentYear,
  renameEdition,
  updateEvent,
} from "@/app/(event)/admin/actions";

export const metadata = { title: "Etkinlikler ve Yıllar" };

// Every event (CONFDSA and the events under /etkinlikler) with its years: open a new year
// (or, for survey-only courses, additional surveys in the same year), choose the current year,
// edit the event, add a new event.
export default async function EventsPage() {
  await requireAdmin();
  const [events, counts] = await Promise.all([
    listEvents(),
    db.response.groupBy({ by: ["editionId"], _count: { _all: true } }),
  ]);
  const responsesOf = (id: string) => counts.find((c) => c.editionId === id)?._count._all ?? 0;
  const nextYear = new Date().getFullYear() + 1;
  const courses = events.filter((event) => event.surveyOnly);

  const eventCard = (event: (typeof events)[number]) => {
    const latest = event.editions[0];
    const isCourse = event.surveyOnly === true;
    const eventResponses = event.editions.reduce((sum, edition) => sum + responsesOf(edition.id), 0);
    const sameYearCount = (year: number) => event.editions.filter((e) => e.year === year).length;

    return (
      <Card
        key={event.id}
        title={event.name}
        description={
          event.template === "CONFERENCE"
            ? "Konferans: sitenin ana sayfası ve sayfaları"
            : isCourse
              ? `Yalnızca anket: /etkinlikler/${event.slug}/anket (sitede görünmez; aynı yılda birden fazla anket açılabilir)`
              : `Etkinlik sayfası: /etkinlikler/${event.slug}`
        }
        actions={<Badge tone="navy">Sertifika: {event.certificatePrefix}-YIL-XXXXXX</Badge>}
      >
        <ul className="divide-y divide-line rounded-2xl ring-1 ring-line">
          {event.editions.map((edition) => {
            const full = { ...edition, event };
            const current = edition.year === event.currentYear;
            const responses = responsesOf(edition.id);
            const path = isCourse ? (surveyPath(full) ?? "/") : editionPath(full);
            const canDelete = responses === 0 && (!current || sameYearCount(edition.year) > 1);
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
                        <SubmitButton
                          tone="danger"
                          size="sm"
                          confirm={`${editionLabel(full)} silinsin mi? Metinleri ve soruları da silinir.`}
                        >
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
                <Field label={isCourse ? "Şu anketten kopyala" : "Şu yıldan kopyala"}>
                  <Select
                    name="sourceId"
                    label={isCourse ? "Şu anketten kopyala" : "Şu yıldan kopyala"}
                    defaultValue={latest.id}
                    options={event.editions.map((edition) => ({
                      value: edition.id,
                      label: editionLabel({ ...edition, event }),
                    }))}
                  />
                </Field>
                {isCourse && (
                  <>
                    <Field
                      label="Anket adı"
                      hint="Panelde, sekme başlığında ve QR dosyasında görünür (örn. Ara Dönem, Dönem Sonu)."
                    >
                      <input name="label" placeholder="Dönem Sonu" className={inputClass} />
                    </Field>
                    <Field
                      label="Kısa adres (isteğe bağlı)"
                      hint={`/etkinlikler/${event.slug}/anket/kisa-ad — boş bırakılırsa anket adından otomatik oluşur.`}
                    >
                      <input name="surveySlug" placeholder="donem-sonu" className={inputClass} />
                    </Field>
                  </>
                )}
              </div>
              <fieldset className="min-w-0 grid gap-2 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-bold text-ink">
                  {isCourse ? "Kopyalanacaklar (kopya yeni ankete aittir)" : "Kopyalanacaklar (kopya yeni yıla aittir)"}
                </legend>
                {(isCourse
                  ? [
                      { name: "texts", label: "Metinler ve başlıklar", on: true },
                      { name: "questions", label: "Anket soruları", on: true },
                      { name: "survey", label: "Anket bilgileri (ders adı, görünür satırlar)", on: true },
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

        <details className="mt-3 rounded-2xl ring-1 ring-line">
          <summary className="cursor-pointer select-none px-4 py-3 font-bold text-ink">Etkinlik bilgileri</summary>
          <ActionForm action={updateEvent} className="space-y-4 border-t border-line p-4">
            <input type="hidden" name="id" value={event.id} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Ad">
                <input name="name" defaultValue={event.name} className={inputClass} />
              </Field>
              <Field label="Sertifika öneki" hint="Yeni sertifikalarda kullanılır; verilmiş numaralar değişmez.">
                <input name="prefix" defaultValue={event.certificatePrefix} className={inputClass} />
              </Field>
              <Field label="Sıra" hint="Etkinlikler sayfasındaki ve paneldeki sıra.">
                <input name="order" type="number" defaultValue={event.order} className={inputClass} />
              </Field>
              <label className="flex items-center gap-3 self-end rounded-xl px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line">
                <input type="checkbox" name="surveyOnly" defaultChecked={isCourse} className="size-4 accent-brand" />
                Yalnızca anket (sitede görünmesin)
              </label>
            </div>
            <SubmitButton tone="navy">Kaydet</SubmitButton>
          </ActionForm>
        </details>

        {!["confdsa", "dsatalks"].includes(event.slug) && (
          <details className="mt-3 rounded-2xl ring-1 ring-red-200">
            <summary className="flex cursor-pointer select-none items-center gap-2 px-4 py-3 font-bold text-red-700">
              <Trash2 className="size-4" /> Etkinliği sil
            </summary>
            <ActionForm action={deleteEvent} className="space-y-4 border-t border-red-100 p-4">
              <input type="hidden" name="id" value={event.id} />
              <p className="text-sm text-muted">
                {eventResponses > 0
                  ? `Bütün yılları, soruları ve ${eventResponses} yanıtıyla birlikte silinir. Verilmiş sertifikalar artık doğrulanamaz. Gerekirse önce Yanıtlar'dan dışa aktarın. Geri alınamaz.`
                  : "Bütün yılları, metinleri ve sorularıyla birlikte silinir. Henüz yanıtı yok. Geri alınamaz."}
              </p>
              {eventResponses > 0 && (
                <Field label={`Onaylamak için kısa adını yazın: ${event.slug}`}>
                  <input name="confirmSlug" autoComplete="off" className={inputClass} />
                </Field>
              )}
              <SubmitButton tone="danger" confirm={`${event.name} bütün yıllarıyla silinsin mi? Bu geri alınamaz.`}>
                <Trash2 className="size-4" /> Etkinliği sil
              </SubmitButton>
            </ActionForm>
          </details>
        )}
      </Card>
    );
  };

  return (
    <>
      <PageHeader
        title="Etkinlikler ve Yıllar"
        description="Her etkinliğin her yılı ayrı tutulur: metinler, konuşmacılar, kurullar, anket, yanıtlar ve sertifikalar. Ders anketlerinde aynı yıl altında birden fazla bağımsız anket ve ayrı QR kod açılabilir."
      />

      {events.filter((event) => !event.surveyOnly).map(eventCard)}

      {courses.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-extrabold text-ink">Ders anketleri</h2>
            <p className="text-sm text-muted">
              Yalnızca anketi kullanılan etkinlikler; sitede görünmezler. Aynı ders altında birden fazla anket açmak veya düzenlemek için birine tıklayın.
            </p>
          </div>
          {courses.map((event) => {
            const total = event.editions.reduce((sum, edition) => sum + responsesOf(edition.id), 0);
            const openCount = event.editions.filter((e) => e.isOpen).length;
            return (
              <details key={event.id} className="group">
                <summary className="flex cursor-pointer select-none list-none items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 shadow-card ring-1 ring-ink/5 transition-shadow hover:shadow-lg group-open:mb-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0">
                    <span className="block truncate font-extrabold text-ink">{event.name}</span>
                    <span className="block text-sm text-muted">
                      {event.editions.length} anket · güncel {event.currentYear}
                      {openCount > 0 ? ` · ${openCount} açık` : ""} · {total} yanıt
                    </span>
                  </span>
                  <ChevronDown className="size-5 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" />
                </summary>
                {eventCard(event)}
              </details>
            );
          })}
        </section>
      )}

      <Card
        title="Yeni etkinlik"
        description="Tek sayfalık etkinlik şablonuyla açılır (DSATalks gibi) ve /etkinlikler sayfasında listelenir. Ders anketi gibi yalnızca anketi kullanılacaksa “Yalnızca anket”i işaretleyin: sitede hiç görünmez, anketi /etkinlikler/kisa-ad/anket adresinde açılır ve sertifika kapalı başlar."
      >
        <ActionForm action={createEvent} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Ad">
              <input name="name" placeholder="Veri Günleri" className={inputClass} />
            </Field>
            <Field label="Kısa ad (adres)" hint="/etkinlikler/kisa-ad">
              <input name="slug" placeholder="veri-gunleri" className={inputClass} />
            </Field>
            <Field label="Sertifika öneki">
              <input name="prefix" placeholder="VG" className={inputClass} />
            </Field>
            <Field label="İlk yıl">
              <input name="year" type="number" defaultValue={new Date().getFullYear()} className={inputClass} />
            </Field>
          </div>
          <label className="flex w-fit items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink ring-1 ring-line">
            <input type="checkbox" name="surveyOnly" className="size-4 accent-brand" />
            Yalnızca anket (ders anketi gibi; sitede görünmesin)
          </label>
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
          <SubmitButton>
            <Plus className="size-4" /> Etkinliği oluştur
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
