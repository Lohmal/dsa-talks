import { connection } from "next/server";
import EventFrame from "@/components/EventFrame";
import SurveyView from "@/components/survey/SurveyView";
import type { SurveyProps } from "@/components/survey/types";
import { eventDefaults } from "@/content/event";
import { certificatesOn, conferenceContent, editionPath, emailDomains, eventContent, type EditionWithEvent } from "@/lib/editions";
import { answeredOnDevice } from "@/lib/device";
import { getQuestions, getScales, getSections, getSurveyState } from "@/lib/survey";
import { scaleById } from "@/lib/scales";
import { normalizeCondition } from "@/lib/conditions";
import { formatRange } from "@/lib/time";
import { sessionTalks, speakerNames, type TalkData } from "@/lib/talks";

const range = (start: Date, end: Date) => ({ tr: formatRange(start, end, "tr"), en: formatRange(start, end, "en") });
const toSurveyTalks = (talks: TalkData[]) =>
  talks.map((talk) => ({ speaker: talk.speaker, title: { tr: talk.titleTr, en: talk.titleEn } }));

// The texts around the survey: an event year brings its own; a conference year shows its own
// survey texts (İçerik → Metinler → Anket of the conference) in the event template's survey
// design, with its own name.
function frameOf(edition: EditionWithEvent) {
  if (edition.event.template === "EVENT") {
    return { content: eventContent(edition), base: edition.event.surveyOnly ? "/" : editionPath(edition) };
  }
  const content = eventDefaults();
  const name = { tr: edition.eventName, en: edition.eventName };
  const messages = content.messages as { meta: Record<string, unknown> };
  const survey = (conferenceContent(edition).messages as { survey: unknown }).survey;
  return { content: { ...content, messages: { ...messages, meta: { ...messages.meta, name }, survey } }, base: "/" };
}

// The "Etkinlik Memnuniyet Anketi" of one event year. Reached by QR code only. Whether the
// form is open is decided per request (admin switch, mode and speaker time windows).
export default async function SurveyPage({ edition }: { edition: EditionWithEvent }) {
  await connection();
  const [state, questions, sections, scales] = await Promise.all([
    getSurveyState(edition),
    getQuestions(edition.id),
    getSections(edition.id),
    getScales(),
  ]);
  let props: SurveyProps;

  if (state.status === "closed") {
    props = { status: "closed" };
  } else if (state.status === "waiting") {
    const next = state.next;
    props = {
      status: "waiting",
      next: next ? { talks: toSurveyTalks(sessionTalks(next)), dateTime: range(next.startsAt, next.endsAt) } : null,
    };
  } else if (state.settings.fullyAnonymous && (await answeredOnDevice(edition.id, state.session?.id ?? null))) {
    props = { status: "sent", session: state.session !== null };
  } else {
    const { settings, session } = state;
    const talks = session ? sessionTalks(session) : [];
    const ids = new Set(questions.map((q) => q.id));
    const known = new Set(sections.map((section) => section.id));
    const shownQuestions = questions.map(({ id, type, textTr, textEn, required, options, allowOther, singleChoice, showIf, sectionId }) => ({
      id,
      type,
      textTr,
      textEn,
      required,
      options: options.map(({ tr, en }) => ({ tr, en })),
      allowOther,
      singleChoice: singleChoice === true,
      showIf: normalizeCondition(showIf),
      // A question of a deleted section falls back to the first, untitled part.
      sectionId: sectionId && known.has(sectionId) ? sectionId : null,
    }));
    props = {
      status: "open",
      editionId: edition.id,
      mode: settings.mode,
      sessionId: session?.id ?? null,
      info: {
        eventName: settings.eventName,
        speaker: session ? speakerNames(talks) : settings.speakersText,
        talks: toSurveyTalks(talks),
        dateTime: session ? range(session.startsAt, session.endsAt) : { tr: settings.eventDateTr, en: settings.eventDateEn },
        venue: { tr: settings.venueTr, en: settings.venueEn },
        show: {
          eventName: settings.showEventName !== false,
          speaker: settings.showSpeaker !== false,
          dateTime: settings.showDateTime !== false,
          venue: settings.showVenue !== false,
        },
      },
      questions: shownQuestions,
      // The untitled part (questions in no section) first, then the sections, each only when a
      // question is asked in it (follow-ups are asked under their question, wherever it is).
      sections: [
        { id: null, title: null, description: null, scaleId: null },
        ...sections.map((section) => ({
          id: section.id,
          title: { tr: section.titleTr, en: section.titleEn },
          description: section.descriptionTr ? { tr: section.descriptionTr, en: section.descriptionEn || section.descriptionTr } : null,
          scaleId: section.scaleId,
        })),
      ]
        .filter((section) => shownQuestions.some((q) => q.sectionId === section.id && !(q.showIf && ids.has(q.showIf.questionId))))
        .map(({ scaleId, ...section }) => {
          const { hint, points } = scaleById(scales, scaleId);
          return { ...section, scale: { hint, points } };
        }),
      anonymous: settings.anonymous === true || settings.fullyAnonymous === true,
      fullyAnonymous: settings.fullyAnonymous === true,
      domains: emailDomains(settings),
    };
  }

  const { content, base } = frameOf(edition);
  // Certificates off for this year: the texts that promise one give way to their plain versions.
  const messages = content.messages as { survey: Record<string, unknown> & { noCertificate: Record<string, unknown> } };
  const shown = certificatesOn(edition)
    ? content
    : { ...content, messages: { ...messages, survey: { ...messages.survey, ...messages.survey.noCertificate } } };
  return (
    <EventFrame content={shown as typeof content} base={base}>
      <SurveyView {...props} />
    </EventFrame>
  );
}
