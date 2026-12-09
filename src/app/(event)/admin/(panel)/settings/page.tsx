import { Award, CalendarPlus, Pencil, Power, Trash2 } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import type { SurveySession } from "@prisma/client";
import { sessionTalks } from "@/lib/talks";
import SessionForm from "@/components/admin/SessionForm";
import FileField from "@/components/admin/FileField";
import { db } from "@/lib/db";
import { adminEdition, certificatesOn, isCourse, conferenceContent, editionLabel, emailDomains, eventContent, type EditionWithEvent } from "@/lib/editions";
import { localize } from "@/lib/bilingual";
import { displayName } from "@/confdsa/data/committees";
import { formatRange, toIstanbulParts, windowStatus } from "@/lib/time";
import type { Messages as EventMessages } from "@/i18n/LanguageProvider";
import type { Messages as ConferenceMessages } from "@/confdsa/i18n/LanguageProvider";
import { Badge, Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import {
  createSession,
  deleteSession,
  saveEventInfo,
  setCertificates,
  setParticipants,
  setMode,
  setSurveyOpen,
  updateSession,
} from "@/app/(event)/admin/actions";

export const metadata = { title: "Anket Ayarları" };

// Speaker names and talk titles of the year's program, offered when adding a time window.
function suggestions(edition: EditionWithEvent) {
  if (edition.event.template === "EVENT") {
    const content = eventContent(edition);
    const titles = (locale: "tr" | "en") =>
      localize<EventMessages>(content.messages, locale).program.days.flatMap((d) => d.sessions.map((s) => s.title));
    return { speakers: content.speakers.map((s) => s.name), titlesTr: titles("tr"), titlesEn: titles("en") };
  }
  const content = conferenceContent(edition);
  const titles = (locale: "tr" | "en") =>
    localize<ConferenceMessages>(content.messages, locale).program.days.flatMap((d) => d.sessions.map((s) => s.title));
  return { speakers: content.speakers.map((s) => displayName(s, "tr")), titlesTr: titles("tr"), titlesEn: titles("en") };
}

// A window as plain form values (Türkiye time) for the client-side form.
function editable(session: SurveySession) {
  const start = toIstanbulParts(session.startsAt);
  return {
    id: session.id,
    date: start.date,
    start: start.time,
    end: toIstanbulParts(session.endsAt).time,
    talks: sessionTalks(session).map(({ speaker, titleTr, titleEn }) => ({ speaker, titleTr, titleEn })),
  };
}

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await adminEdition();
  const [sessions, counts, held] = await Promise.all([
    db.surveySession.findMany({ where: { editionId: settings.id }, orderBy: { startsAt: "asc" } }),
    db.response.groupBy({ by: ["sessionId"], where: { editionId: settings.id }, _count: { _all: true } }),
    db.response.count({ where: { editionId: settings.id, emailStatus: "held" } }),
  ]);
  const certificates = certificatesOn(settings);
  const suggested = suggestions(settings);
  const responsesOf = (id: string) => counts.find((c) => c.sessionId === id)?._count._all ?? 0;
  const showTalks = !settings.event.surveyOnly || settings.mode === "SESSION";
  // A course survey has no speakers, date or venue; the certificate fields only matter while it gives
  // certificates. Hidden fields are sent unchanged so saving keeps them.
  const course = await isCourse(settings.event);
  const kept = (name: string, value: string | null | undefined) => <input key={name} type="hidden" name={name} value={value ?? ""} />;

  return (
    <>
      <PageHeader
        title={`Anket Ayarları · ${editionLabel(settings)}`}
        description={showTalks ? "Anketin açık olup olmadığını, ankette görünen bilgileri, kimlerin yanıt verebileceğini ve konuşmacı oturumlarını buradan yönetin." : "Anketin açık olup olmadığını, ankette görünen bilgileri ve kimlerin yanıt verebileceğini buradan yönetin."}
      />

      {/* Talk titles of the site's program, offered as suggestions when adding a time window. */}
      <datalist id="speaker-names">
        {[...new Set(suggested.speakers)].map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <datalist id="titles-tr">
        {[...new Set(suggested.titlesTr)].map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
      <datalist id="titles-en">
        {[...new Set(suggested.titlesEn)].map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Kayıt durumu" description="Kapalıyken anket sayfasında “Kayıt süresi sona erdi” yazar.">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={`grid size-12 place-items-center rounded-2xl ${settings.isOpen ? "bg-emerald-50 text-emerald-600" : "bg-brand/10 text-brand"}`}>
                <Power className="size-6" />
              </span>
              <div>
                <p className="text-lg font-extrabold text-ink">{settings.isOpen ? "Yanıt alınıyor" : "Kayıt kapalı"}</p>
                <p className="text-sm text-muted">
                  {settings.isOpen
                    ? settings.mode === "SESSION"
                      ? "Yalnızca oturum saatleri içinde açık."
                      : "Siz kapatana kadar açık."
                    : "Yeni yanıt kabul edilmiyor."}
                </p>
              </div>
            </div>
            <ActionForm action={setSurveyOpen}>
              <input type="hidden" name="open" value={settings.isOpen ? "0" : "1"} />
              <SubmitButton tone={settings.isOpen ? "danger" : "primary"}>
                {settings.isOpen ? "Kaydı kapat" : "Kaydı aç"}
              </SubmitButton>
            </ActionForm>
          </div>
        </Card>

        <Card
          title="Sertifika"
          description="Kapalıyken anket yanıt toplamaya devam eder ama sertifika verilmez, e-posta gönderilmez; anket sayfasında da sertifikadan söz edilmez."
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={`grid size-12 place-items-center rounded-2xl ${certificates ? "bg-emerald-50 text-emerald-600" : "bg-brand/10 text-brand"}`}>
                <Award className="size-6" />
              </span>
              <div>
                <p className="text-lg font-extrabold text-ink">{certificates ? "Sertifika veriliyor" : "Sertifika verilmiyor"}</p>
                <p className="text-sm text-muted">
                  {certificates
                    ? "Anketi dolduran herkes sertifikasını hemen indirir ve e-postayla alır."
                    : held
                      ? `Kapalıyken ${held} kişi anketi doldurdu; sertifikaları yok.`
                      : "Anketi dolduranlar sertifika almıyor."}
                </p>
              </div>
            </div>
            {certificates ? (
              <ActionForm action={setCertificates}>
                <input type="hidden" name="on" value="0" />
                <SubmitButton
                  tone="danger"
                  confirm="Sertifika kapatılsın mı? Bundan sonra anketi dolduranlar sertifika alamaz ve e-posta gönderilmez. Yanıtları yine kaydedilir; sertifikayı yeniden açtığınızda onlara da gönderip göndermemeyi seçebilirsiniz."
                >
                  Sertifikayı kapat
                </SubmitButton>
              </ActionForm>
            ) : held ? (
              <div className="flex flex-wrap gap-2">
                <ActionForm action={setCertificates}>
                  <input type="hidden" name="on" value="1" />
                  <input type="hidden" name="send" value="1" />
                  <SubmitButton
                    confirm={`Sertifika açılsın ve kapalıyken anketi dolduran ${held} kişinin sertifikası e-postayla gönderilsin mi?`}
                  >
                    Aç ve {held} kişiye de gönder
                  </SubmitButton>
                </ActionForm>
                <ActionForm action={setCertificates}>
                  <input type="hidden" name="on" value="1" />
                  <SubmitButton
                    tone="outline"
                    confirm={`Sertifika açılsın mı? Kapalıyken anketi dolduran ${held} kişi sertifikasız kalır; sonradan Yanıtlar sayfasından tek tek verebilirsiniz.`}
                  >
                    Aç, yalnızca yeni dolduranlar
                  </SubmitButton>
                </ActionForm>
              </div>
            ) : (
              <ActionForm action={setCertificates}>
                <input type="hidden" name="on" value="1" />
                <SubmitButton confirm="Sertifika açılsın mı? Bundan sonra anketi dolduranlar sertifika alır.">Sertifikayı aç</SubmitButton>
              </ActionForm>
            )}
          </div>
        </Card>
      </div>

      <Card
        title={course ? "Ders bilgileri" : "Etkinlik bilgileri"}
        description={
          course
            ? "Anket sayfasının üstünde ve sertifikalarda yazan ders adı."
            : "Anket sayfasındaki bilgi tablosunda ve toplantı bazındaki sertifikalarda kullanılır."
        }
      >
        <ActionForm action={saveEventInfo}>
          {course && (
            <>
              {kept("speakersText", settings.speakersText)}
              {kept("eventDateTr", settings.eventDateTr)}
              {kept("eventDateEn", settings.eventDateEn)}
              {kept("venueTr", settings.venueTr)}
              {kept("venueEn", settings.venueEn)}
              {settings.showEventName !== false && kept("showEventName", "on")}
              {settings.showSpeaker !== false && kept("showSpeaker", "on")}
              {settings.showDateTime !== false && kept("showDateTime", "on")}
              {settings.showVenue !== false && kept("showVenue", "on")}
            </>
          )}
          {!certificates && (
            <>
              {kept("certificateDate", settings.certificateDate)}
              {kept("certificateLogo", settings.certificateLogo)}
            </>
          )}
          {!course && (
            <fieldset className="min-w-0 mb-5 rounded-xl bg-surface/60 px-4 py-3 ring-1 ring-line">
              <legend className="px-1 text-sm font-bold text-ink">Ankette gösterilecek satırlar</legend>
              <p className="mb-2 text-xs text-muted">
                İşareti kaldırılan satır anket sayfasında görünmez ve boş bırakılabilir (örn. ders anketlerinde konuşmacı, tarih ve yer).
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {(
                  [
                    ["showEventName", "Etkinlik adı", settings.showEventName],
                    ["showSpeaker", "Konuşmacı", settings.showSpeaker],
                    ["showDateTime", "Tarih ve saat", settings.showDateTime],
                    ["showVenue", "Etkinlik yeri", settings.showVenue],
                  ] as const
                ).map(([name, label, value]) => (
                  <label key={name} className="flex min-h-10 items-center gap-2 text-sm font-semibold text-ink">
                    <input type="checkbox" name={name} defaultChecked={value !== false} className="size-4 accent-brand" />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={course ? "Ders adı" : "Etkinlik adı"}>
              <input name="eventName" defaultValue={settings.eventName} className={inputClass} />
            </Field>
            {!course && (
              <>
                <Field label="Konuşmacılar" hint="Toplantı bazında modda “Konuşmacı” satırında görünür.">
                  <input name="speakersText" defaultValue={settings.speakersText} className={inputClass} />
                </Field>
                <Field label="Tarih ve saat (TR)">
                  <input name="eventDateTr" defaultValue={settings.eventDateTr} className={inputClass} />
                </Field>
                <Field label="Tarih ve saat (EN)">
                  <input name="eventDateEn" defaultValue={settings.eventDateEn} className={inputClass} />
                </Field>
                <Field label="Etkinlik yeri (TR)">
                  <input name="venueTr" defaultValue={settings.venueTr} className={inputClass} />
                </Field>
                <Field label="Etkinlik yeri (EN)">
                  <input name="venueEn" defaultValue={settings.venueEn} className={inputClass} />
                </Field>
              </>
            )}
            {certificates && (
              <>
                <Field
                  label="Sertifikadaki tarih"
                  hint="Toplantı bazındaki sertifikalarda yazar (İngilizce). Konuşmacı bazında oturum tarihi kullanılır."
                >
                  <input name="certificateDate" defaultValue={settings.certificateDate} className={inputClass} />
                </Field>
                <Field
                  label="Sertifikadaki ikinci logo"
                  hint="Üniversite logosunun yanında çıkar. Boş bırakılırsa DSATalks için DSATalks logosu, diğerlerinde yalnızca üniversite logosu kullanılır."
                >
                  <FileField name="certificateLogo" defaultValue={settings.certificateLogo ?? ""} as="png" />
                </Field>
              </>
            )}
          </div>
          <SubmitButton tone="navy" className="mt-5">
            Kaydet
          </SubmitButton>
        </ActionForm>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Katılımcılar"
          description="Kimin, nasıl yanıt verebileceği. Değişiklik yalnızca bundan sonraki yanıtları etkiler."
        >
          <ActionForm action={setParticipants} className="space-y-4">
            <Field
              label="Kabul edilen e-posta uzantıları"
              hint="Boş bırakılırsa her adres kabul edilir. Birden fazlasını virgülle ayırın, örn. ogr.atu.edu.tr, atu.edu.tr"
            >
              <input name="emailDomains" defaultValue={emailDomains(settings).join(", ")} placeholder="ogr.atu.edu.tr, atu.edu.tr" className={inputClass} />
            </Field>
            <label className="flex items-start gap-3 rounded-xl px-3 py-3 text-sm ring-1 ring-line">
              <input type="checkbox" name="anonymous" defaultChecked={settings.anonymous === true} className="mt-0.5 size-4 accent-brand" />
              <span>
                <span className="block font-bold text-ink">Anonim anket</span>
                <span className="block text-muted">
                  Ad soyad sorulmaz. E-posta yalnızca herkesin bir kez yanıt vermesi için kullanılır ve geri çözülemeyecek
                  biçimde saklanır; panelde ve Excel’de kimin hangi yanıtı verdiği görünmez. Anonim ankette sertifika verilemez.
                </span>
              </span>
            </label>
            <SubmitButton confirm={settings.anonymous ? undefined : "Anonim anket seçiliyse sertifika kapanır ve bundan sonraki yanıtlarda kim olduğu saklanmaz. Kaydedilsin mi?"}>
              Kaydet
            </SubmitButton>
          </ActionForm>
        </Card>

        {/* A survey-only event (e.g. a course) collects once per address; the mode and the talk
            windows only show if it was switched to talks before. */}
        {showTalks && (
          <Card title="Toplama modu" description="Her e-posta adresi kapsam başına bir kez sertifika alır.">
            <ActionForm action={setMode}>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    value: "EVENT",
                    title: "Toplantı bazında",
                    text: "Kayıt açık olduğu sürece; her e-posta bir kez.",
                  },
                  {
                    value: "SESSION",
                    title: "Konuşmacı bazında",
                    text: "Yalnızca aşağıdaki oturum saatlerinde; her oturumda bir kez.",
                  },
                ].map((option) => (
                  <label
                    key={option.value}
                    className="relative cursor-pointer rounded-xl p-4 ring-1 ring-line transition has-checked:bg-ink has-checked:text-white has-checked:ring-ink"
                  >
                    <input
                      type="radio"
                      name="mode"
                      value={option.value}
                      defaultChecked={settings.mode === option.value}
                      className="peer sr-only"
                    />
                    <span className="block font-extrabold">{option.title}</span>
                    <span className="mt-1 block text-sm opacity-75">{option.text}</span>
                  </label>
                ))}
              </div>
              <SubmitButton tone="navy" className="mt-4">
                Modu kaydet
              </SubmitButton>
            </ActionForm>
          </Card>
        )}
      </div>

      {showTalks && (
        <Card
          title="Konuşmacı oturumları"
          description="Konuşmacı bazında modda anket yalnızca bu saatlerde açılır. Saatler Türkiye saatidir (UTC+3)."
          actions={settings.mode === "SESSION" ? <Badge tone="green">Kullanımda</Badge> : <Badge>Toplantı bazında modda kullanılmaz</Badge>}
          padded={false}
        >
          {sessions.length > 0 && (
            <ul className="divide-y divide-line">
              {sessions.map((session) => {
                const status = windowStatus(session.startsAt, session.endsAt);
                return (
                  <li key={session.id} className="px-5 py-4 sm:px-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-ink">{formatRange(session.startsAt, session.endsAt, "tr")}</p>
                        <ul className="mt-1 space-y-0.5 text-sm">
                          {sessionTalks(session).map((talk) => (
                            <li key={talk.speaker + talk.titleTr} className="text-ink">
                              {talk.titleTr} <span className="text-muted">· {talk.speaker}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-1 text-xs font-semibold text-muted">{responsesOf(session.id)} yanıt</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {status === "live" && <Badge tone="green">Şu an açık</Badge>}
                        {status === "upcoming" && <Badge tone="navy">Yaklaşan</Badge>}
                        {status === "past" && <Badge>Bitti</Badge>}
                        <ActionForm action={deleteSession}>
                          <input type="hidden" name="id" value={session.id} />
                          <SubmitButton
                            tone="ghost"
                            size="sm"
                            confirm="Oturum silinsin mi? Bu oturumda verilen yanıtlar silinmez."
                          >
                            <Trash2 className="size-4" />
                            <span className="sr-only">Sil</span>
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    </div>
                    <details className="group mt-2">
                      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
                        <Pencil className="size-3.5" /> Düzenle
                      </summary>
                      <SessionForm action={updateSession} session={editable(session)} submit="Değişiklikleri kaydet" />
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-line bg-surface/60 px-5 py-5 sm:px-6">
            <p className="flex items-center gap-2 font-extrabold text-ink">
              <CalendarPlus className="size-4 text-brand" /> Yeni oturum ekle
            </p>
            <SessionForm action={createSession} submit="Oturumu ekle" />
          </div>
        </Card>
      )}
    </>
  );
}
