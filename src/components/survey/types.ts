// Plain data passed from a survey page (server) to the survey UI (client).

import type { QuestionConditionData } from "@/lib/conditions";

type Bilingual = { tr: string; en: string };

export type SurveyQuestion = {
  id: string;
  type: "RATING" | "TEXT" | "CHOICE";
  textTr: string;
  textEn: string;
  required: boolean;
  options: Bilingual[]; // CHOICE
  allowOther: boolean; // CHOICE
  singleChoice: boolean; // CHOICE: radio instead of checkboxes
  showIf: QuestionConditionData | null; // conditional visibility
  sectionId: string | null; // its part of the survey; null: the first, untitled part
};

// A part of the survey, shown as its own page when there are several. id null: the questions in no
// section (first, untitled). scale: what its rating questions are answered on, lowest point first.
export type SurveySection = {
  id: string | null;
  title: Bilingual | null;
  description: Bilingual | null;
  scale: { hint: Bilingual; points: Bilingual[] };
};

export type SurveyTalk = { speaker: string; title: Bilingual };

export type SurveyInfo = {
  eventName: string;
  speaker: string; // all speakers of the window, or the event's speakers in EVENT mode
  talks: SurveyTalk[]; // empty in EVENT mode
  dateTime: Bilingual;
  venue: Bilingual;
  show: { eventName: boolean; speaker: boolean; dateTime: boolean; venue: boolean }; // Anket Ayarları → Etkinlik bilgileri
};

export type SurveyProps =
  | { status: "closed" }
  // Fully anonymous and already answered from this device (for this speaker window in that mode).
  | { status: "sent"; session: boolean }
  | { status: "waiting"; next: { talks: SurveyTalk[]; dateTime: Bilingual } | null }
  | {
      status: "open";
      editionId: string; // the event year this survey belongs to
      mode: "EVENT" | "SESSION";
      sessionId: string | null;
      info: SurveyInfo;
      questions: SurveyQuestion[];
      sections: SurveySection[]; // in order; only those with questions
      anonymous: boolean; // no name asked, the e-mail is not kept as it is
      fullyAnonymous: boolean; // neither name nor e-mail asked; one answer per device
      domains: string[]; // accepted e-mail domains; empty: every address
    };

export type SubmitResult =
  | {
      status: "success";
      certificate: boolean; // false: certificates are off for this year (no download, no mail)
      name: string;
      email: string;
      certificateNo: string;
      token: string;
    }
  | {
      status: "error";
      code: "invalid" | "closed" | "duplicate" | "duplicateSession" | "duplicateDevice" | "duplicateDeviceSession" | "domain" | "server";
      fields?: string[]; // "name", "email" or question ids
    };
