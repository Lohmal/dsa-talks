import { RotateCcw } from "lucide-react";
import { requireAdmin } from "@/lib/admin";
import { adminEdition, conferenceContent, contentVersion, editionLabel, editionPath, eventContent, isCourse } from "@/lib/editions";
import { localize } from "@/lib/bilingual";
import { conferenceDefaults } from "@/confdsa/content";
import { eventDefaults } from "@/content/event";
import type { Messages as ConferenceMessages } from "@/confdsa/i18n/LanguageProvider";
import { Card, PageHeader } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import ContentEditor from "@/components/admin/content/ContentEditor";
import { resetContent, saveContent } from "@/app/(event)/admin/actions";

export const metadata = { title: "İçerik" };

// Of "Genel (ad, tarih, yer)" a course survey keeps only the name.
const SURVEY_ONLY_LABELS = { "messages.meta": "Anket adı" };

// A course survey's names for the parts that speak of an event.
const COURSE_LABELS = {
  ...SURVEY_ONLY_LABELS,
  "messages.meta.name": "Ders adı",
  "messages.survey.info.eventName": "“Ders” etiketi (anketin üstündeki bilgi satırı)",
  "messages.mail": "Sertifika e-postası ({event} = ders adı, {name} = katılımcı)",
  "messages.survey.backHome": "“Sayfaya dön” bağlantısı ({event} = ders adı)",
  "site.eventLogo": "Ders logosu (yüklenirse ders adının yerine çıkar; boşsa ad yazıyla görünür)",
};

// A survey-only event (e.g. a course survey) has no event page: its parts are not offered. They
// stay saved as they are; only what the survey page, its certificate and e-mail use remains: the
// name, the survey, KVKK, cookie, certificate and mail texts, the logos, e-mail and KVKK links.
// (The certificate check page, /dogrula, shows the DSATalks texts, so "verify" goes too.)
// The rating scale texts are set per section on Sorular now (Puan ölçekleri), not here.
const SCALE_HIDDEN = ["messages.survey.scale", "messages.survey.scaleHint"];

const SURVEY_ONLY_HIDDEN = [
  ...["committees", "album", "sponsors"],
  ...["nav", "hero", "info", "about", "speakers", "program", "venue", "footer", "committees", "album", "sponsors", "verify"].map(
    (key) => `messages.${key}`,
  ),
  ...["year", "slogan", "university", "universityShort", "department", "dateRange", "weekdays", "venue", "venueDetail", "venueFull", "address"].map(
    (key) => `messages.meta.${key}`,
  ),
  ...["eventLogoDark", "websiteUrl", "universityUrl", "departmentUrl", "instagram", "linkedin", "github", "youtube", "x", "facebook", "mapQuery"].map(
    (key) => `site.${key}`,
  ),
];

// A course survey also has no speakers (a survey-only event keeps them: its speaker windows are
// filled from them), no speaker, talk, date or venue rows, no speaker windows (it is open
// for the whole course) and no talks on its certificate. A survey-only event keeps these.
const COURSE_HIDDEN = [
  "speakers",
  ...["speaker", "talk", "dateTime", "venue"].map((key) => `messages.survey.info.${key}`),
  ...["waitingTitle", "waitingText", "next"].map((key) => `messages.survey.${key}`),
  ...["attendingTalk", "attendingTalks", "by", "and"].map((key) => `messages.certificate.${key}`),
  "messages.mail.talk",
];

// Everything the chosen year shows on the site: texts in both languages, contact details,
// speakers, committees and (for the conference) which pages are published.
export default async function ContentPage() {
  await requireAdmin();
  const edition = await adminEdition();
  const conference = edition.event.template === "CONFERENCE";
  const course = await isCourse(edition.event);
  const content = conference ? conferenceContent(edition) : eventContent(edition);
  const defaults = conference ? conferenceDefaults() : eventDefaults();
  const pageLabels = conference ? localize<ConferenceMessages>(content.messages, "tr").nav : {};

  return (
    <>
      <PageHeader
        title={`İçerik · ${editionLabel(edition)}`}
        description={
          edition.event.surveyOnly
            ? "Bu yalnızca anket olan bir etkinlik: etkinlik sayfasının bölümleri gizlendi. Burada anket, KVKK, sertifika ve e-posta metinleri ile logolar var. Değişiklikler “Kaydet”e basınca hemen görünür."
            : `Bu yılın sayfasında (${editionPath(edition)}) görünen her şey. Değişiklikler “Kaydet”e basınca sitede hemen görünür; önceki yıllar etkilenmez.`
        }
      />
      <ContentEditor
        key={edition.id}
        version={contentVersion(edition.content)}
        initial={JSON.parse(JSON.stringify(content))}
        defaults={JSON.parse(JSON.stringify(defaults))}
        pageLabels={pageLabels as Record<string, string>}
        hidden={[...SCALE_HIDDEN, ...(edition.event.surveyOnly ? SURVEY_ONLY_HIDDEN : []), ...(course ? COURSE_HIDDEN : [])]}
        labels={course ? COURSE_LABELS : edition.event.surveyOnly ? SURVEY_ONLY_LABELS : undefined}
        saveAction={saveContent}
      />
      <Card title="Varsayılanlara dön" description="Bu yıl için kaydedilen bütün içerik silinir ve sitenin kodundaki ilk hâline döner.">
        <ActionForm action={resetContent}>
          <SubmitButton tone="danger" confirm="Bu yılın bütün içerik değişiklikleri silinsin mi? Bu geri alınamaz.">
            <RotateCcw className="size-4" /> Varsayılanlara döndür
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
