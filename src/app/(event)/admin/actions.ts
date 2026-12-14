"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { prefixOf, slugify } from "@/lib/slug";
import type { Event } from "@prisma/client";
import { ADMIN_EDITION_COOKIE, adminEdition, certificatesOn, conferenceContent, contentVersion, editionLabel, emailDomains, eventContent, getEdition, isCourse, visibleEdition, type EditionWithEvent } from "@/lib/editions";
import { accessList, canCreateIn, canDeleteEvent, canManageEvent, canManageUser, canSee, isSuper, roleOf, type Viewer } from "@/lib/access";
import { seedQuestions } from "@/lib/bootstrap";
import { DEFAULT_SCALE, MAX_POINTS, MIN_POINTS } from "@/lib/scales";
import { eventDefaults } from "@/content/event";
import { fromIstanbul } from "@/lib/time";
import { queueCertificateMail, releaseHeldCertificates, requeueFailedMails } from "@/lib/mailQueue";
import { normalizeCondition, remapCondition, wouldCreateCycle, type QuestionConditionData } from "@/lib/conditions";
import type { ActionState } from "@/components/admin/forms";

// Every action re-checks the admin session first; the forms live in src/app/(event)/admin/(panel).
// Survey settings, windows, questions and responses belong to the event year chosen at the top
// of the panel (adminEdition); changes by id also check that year, so a form left open while
// another year was chosen cannot touch the wrong one.

const ok = (message: string): ActionState => {
  revalidatePath("/admin", "layout");
  return { ok: true, message };
};
const fail = (message: string): ActionState => ({ ok: false, message });
const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const objectId = z.string().regex(/^[a-f0-9]{24}$/);
const firstError = (error: z.ZodError) => error.issues[0]?.message ?? "Geçersiz değer.";

// ── Event year shown in the panel ─────────────────────────────────────────────────────

// The chosen year, if it is still the one the form was drawn for (forms.tsx ShownEdition).
// Null when another tab chose a different year in the meantime.
async function formEdition(formData: FormData) {
  const edition = await adminEdition();
  const shown = text(formData, "_edition");
  return !shown || shown === edition.id ? edition : null;
}
const YEAR_CHANGED = fail("Panelde seçili yıl başka bir sekmede değişti. Yanlış yıla yazmamak için kaydedilmedi; sayfayı yenileyin.");

export async function selectEdition(id: string) {
  if (!(await visibleEdition(id))) return;
  (await cookies()).set(ADMIN_EDITION_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/admin", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/admin", "layout");
}

// Chooses a year in the panel and opens its overview (from the course comparison).
export async function openOverview(_: ActionState, formData: FormData): Promise<ActionState> {
  await selectEdition(text(formData, "id"));
  redirect(formData.get("to") === "questions" ? "/admin/questions" : "/admin");
}

// ── Survey switch, mode and event details ────────────────────────────────────────────

export async function setSurveyOpen(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const isOpen = formData.get("open") === "1";
  await db.edition.update({ where: { id: edition.id }, data: { isOpen } });
  return ok(isOpen ? "Anket açıldı; yanıt alınıyor." : "Anket kapatıldı; artık yanıt alınmıyor.");
}

// Certificates on or off for the chosen year. Switching on can hand out the certificates of
// those who answered while they were off (send=1); otherwise they stay without one.
export async function setCertificates(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const on = formData.get("on") === "1";
  if (on && edition.anonymous) return fail("Anonim ankette sertifika verilemez; önce anonimliği kapatın.");
  await db.edition.update({ where: { id: edition.id }, data: { certificates: on } });
  if (!on) return ok("Sertifika kapatıldı; bundan sonra anketi dolduranlar sertifika almaz.");
  if (formData.get("send") !== "1") return ok("Sertifika açıldı; bundan sonra anketi dolduranlar sertifika alır.");
  const count = await releaseHeldCertificates(edition.id);
  return ok(`Sertifika açıldı; sertifikasız kalan ${count} kişinin sertifikası sırayla gönderiliyor.`);
}

// Who may answer a year's survey: the participant fields of a form ("emailDomains", "privacy":
// open | anonymous | full) as the fields of the year, or the error to show. An anonymous survey
// keeps no address to send a certificate to, so it switches certificates off.
type Participants = { anonymous: boolean; fullyAnonymous: boolean; emailDomains: string; certificates?: false };
function participantsOf(formData: FormData): { error: string } | { data: Participants } {
  const privacy = formData.get("privacy");
  const fullyAnonymous = privacy === "full";
  const anonymous = fullyAnonymous || privacy === "anonymous";
  // The same parsing the survey uses when it checks an address.
  const domains = emailDomains({ emailDomains: text(formData, "emailDomains") });
  const bad = domains.find((domain) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain));
  if (bad) return { error: `“${bad}” bir e-posta uzantısı değil (örnek: ogr.atu.edu.tr).` };
  return { data: { anonymous, fullyAnonymous, emailDomains: domains.join(", "), ...(anonymous && { certificates: false as const }) } };
}

export async function setParticipants(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const participants = participantsOf(formData);
  if ("error" in participants) return fail(participants.error);
  await db.edition.update({ where: { id: edition.id }, data: participants.data });
  const { anonymous, fullyAnonymous } = participants.data;
  return ok(
    fullyAnonymous
      ? "Tam anonim açıldı: ad soyad ve e-posta sorulmuyor, sertifika kapandı; her cihaz bir kez gönderebilir."
      : anonymous
        ? "Anonim açıldı: ad soyad sorulmuyor, sertifika kapandı."
        : "Katılımcı ayarları kaydedildi.",
  );
}

export async function setMode(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const mode = formData.get("mode") === "SESSION" ? "SESSION" : "EVENT";
  await db.edition.update({ where: { id: edition.id }, data: { mode } });
  return ok(mode === "EVENT" ? "Toplantı bazında moda geçildi." : "Konuşmacı bazında moda geçildi.");
}

const eventInfo = z.object({
  eventName: z.string().min(2, "Etkinlik adı gerekli."),
  speakersText: z.string().max(300),
  eventDateTr: z.string().max(200),
  eventDateEn: z.string().max(200),
  venueTr: z.string().max(200),
  venueEn: z.string().max(200),
  certificateDate: z.string().max(200),
  // An uploaded file (/uploads/...) or a file of the site (/images/...); empty: the default.
  certificateLogo: z
    .string()
    .max(300)
    .refine((value) => value === "" || /^\/(images|uploads)\/[\w./-]+$/.test(value), "Logo adresi geçersiz.")
    .transform((value) => value || null),
});

export async function saveEventInfo(_: ActionState, formData: FormData) {
  await requireAdmin();
  const parsed = eventInfo.safeParse(Object.fromEntries(Object.keys(eventInfo.shape).map((k) => [k, text(formData, k)])));
  if (!parsed.success) return fail(firstError(parsed.error));
  const show = {
    showEventName: formData.get("showEventName") === "on",
    showSpeaker: formData.get("showSpeaker") === "on",
    showDateTime: formData.get("showDateTime") === "on",
    showVenue: formData.get("showVenue") === "on",
  };
  // A row shown on the survey needs its text; a hidden one may stay empty.
  const d = parsed.data;
  const missing = [
    show.showSpeaker && d.speakersText.length < 2 && "Konuşmacılar",
    show.showDateTime && (d.eventDateTr.length < 2 || d.eventDateEn.length < 2) && "Tarih ve saat (TR ve EN)",
    show.showVenue && (d.venueTr.length < 2 || d.venueEn.length < 2) && "Etkinlik yeri (TR ve EN)",
  ].filter(Boolean);
  if (missing.length) return fail(`Ankette gösterilecek alanlar boş: ${missing.join(", ")}. Doldurun ya da “Ankette göster” işaretini kaldırın.`);
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  await db.edition.update({ where: { id: edition.id }, data: { ...d, ...show } });
  return ok((await isCourse(edition.event)) ? "Ders bilgileri kaydedildi." : "Etkinlik bilgileri kaydedildi.");
}

// ── Speaker time windows (SESSION mode) ─────────────────────────────────────────────

// A window has one or more talks; the form sends one speaker/titleTr/titleEn triple per talk.
async function readSession(formData: FormData) {
  const all = (key: string) => formData.getAll(key).map((value) => String(value).trim());
  const [speakers, titlesTr, titlesEn] = [all("speaker"), all("titleTr"), all("titleEn")];
  const talks = speakers
    .map((speaker, i) => ({ speaker, titleTr: titlesTr[i] ?? "", titleEn: titlesEn[i] ?? "" }))
    .filter((talk) => talk.speaker || talk.titleTr || talk.titleEn)
    .map((talk) => ({ ...talk, titleTr: talk.titleTr || talk.titleEn, titleEn: talk.titleEn || talk.titleTr }));
  const startsAt = fromIstanbul(text(formData, "date"), text(formData, "start"));
  const endsAt = fromIstanbul(text(formData, "date"), text(formData, "end"));

  if (talks.length === 0) return { error: "En az bir konuşmacı ekleyin." };
  if (talks.some((talk) => talk.speaker.length < 2)) return { error: "Her konuşmanın konuşmacı adını yazın." };
  if (talks.some((talk) => !talk.titleTr)) return { error: "Her konuşmanın başlığını yazın." };
  if (!startsAt || !endsAt) return { error: "Tarih ve saatleri eksiksiz girin." };
  if (endsAt <= startsAt) return { error: "Bitiş saati başlangıçtan sonra olmalı." };

  // Clearing the old single-talk fields moves a window saved in the old format to `talks`.
  return { data: { talks, speaker: null, titleTr: null, titleEn: null, startsAt, endsAt } };
}

async function overlaps(editionId: string, startsAt: Date, endsAt: Date, exceptId?: string) {
  return db.surveySession.findFirst({
    where: { editionId, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(exceptId && { id: { not: exceptId } }) },
  });
}

export async function createSession(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readSession(formData);
  if (!result.data) return fail(result.error!);
  if (await overlaps(edition.id, result.data.startsAt, result.data.endsAt)) {
    return fail("Bu saat aralığı başka bir oturumla çakışıyor.");
  }
  await db.surveySession.create({ data: { ...result.data, editionId: edition.id } });
  return ok("Oturum eklendi.");
}

export async function updateSession(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  if (!id.success) return fail("Oturum bulunamadı.");
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readSession(formData);
  if (!result.data) return fail(result.error!);
  if (await overlaps(edition.id, result.data.startsAt, result.data.endsAt, id.data)) {
    return fail("Bu saat aralığı başka bir oturumla çakışıyor.");
  }
  await db.surveySession.updateMany({ where: { id: id.data, editionId: edition.id }, data: result.data });
  return ok("Oturum güncellendi.");
}

export async function deleteSession(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  if (!id.success) return fail("Oturum bulunamadı.");
  // Responses keep their own copy of the speaker and talk, so they stay intact.
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  await db.surveySession.deleteMany({ where: { id: id.data, editionId: edition.id } });
  return ok("Oturum silindi.");
}

// ── Survey questions ────────────────────────────────────────────────────────────────

const question = z.object({
  type: z.enum(["RATING", "TEXT", "CHOICE"]),
  textTr: z.string().min(3, "Soru metni (TR) gerekli.").max(500),
  textEn: z.string().max(500),
  required: z.boolean(),
  allowOther: z.boolean(),
  singleChoice: z.boolean(),
});

// Choice options come as rows of Turkish and English boxes (English optional); empty rows drop out.
function readOptions(formData: FormData) {
  const en = formData.getAll("optionEn").map((v) => String(v).trim());
  return formData
    .getAll("optionTr")
    .map((v, i) => ({ tr: String(v).trim(), en: en[i] ?? "" }))
    .filter((o) => o.tr)
    .map((o) => ({ tr: o.tr, en: o.en || o.tr }));
}

async function readQuestion(formData: FormData, editionId: string, currentId?: string) {
  const parsed = question.safeParse({
    type: text(formData, "type"),
    textTr: text(formData, "textTr"),
    textEn: text(formData, "textEn"),
    required: formData.get("required") === "on",
    allowOther: formData.get("allowOther") === "on",
    singleChoice: formData.get("singleChoice") === "on",
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const choice = parsed.data.type === "CHOICE";
  const options = choice ? readOptions(formData) : [];
  if (new Set(options.map((o) => o.tr)).size < options.length) return { error: "Aynı seçenek iki kez yazılmış." };
  if (choice && options.length < 2) return { error: "Seçenekli soruya en az iki seçenek yazın." };

  // Its section (page) of this survey; none: the first, untitled part.
  const sectionId = text(formData, "sectionId") || null;
  if (sectionId && !(objectId.safeParse(sectionId).success && (await db.section.count({ where: { id: sectionId, editionId } })))) {
    return { error: "Soru bölümü bulunamadı." };
  }

  // Optional condition: show this question only when another RATING/CHOICE question got one of these answers.
  const parentId = text(formData, "showIfQuestionId");
  let showIf: { questionId: string; ratings: number[]; choices: string[]; other: boolean } | null = null;
  if (parentId) {
    if (!objectId.safeParse(parentId).success) return { error: "Bağlı olunan soru bulunamadı." };
    const existing = await db.question.findMany({
      where: { editionId },
      select: { id: true, type: true, options: true, allowOther: true, showIf: true, sectionId: true },
    });
    const byId = new Map(existing.map((q) => [q.id, q]));
    const parent = byId.get(parentId);
    if (!parent) return { error: "Bağlı olunan soru bulunamadı." };
    if (parent.type !== "RATING" && parent.type !== "CHOICE") {
      return { error: "Koşul yalnızca puanlı veya seçenekli bir soruya bağlanabilir." };
    }
    if (wouldCreateCycle(currentId, parent.id, byId)) {
      return { error: "Sorular birbirine döngü oluşturacak şekilde bağlanamaz." };
    }
    if (parent.type === "RATING") {
      const points = await pointsOf(parent.sectionId);
      const ratings = [
        ...new Set(formData.getAll("showIfRatings").map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= points)),
      ].sort((a, b) => b - a);
      if (!ratings.length) return { error: "Koşul için en az bir puan seçin." };
      showIf = { questionId: parent.id, ratings, choices: [], other: false };
    } else {
      const validOptions = new Set(parent.options.map((o) => o.tr));
      const choices = [
        ...new Set(
          formData
            .getAll("showIfChoices")
            .map((v) => String(v).trim())
            .filter((v) => validOptions.has(v)),
        ),
      ];
      const other = parent.allowOther && formData.get("showIfOther") === "on";
      if (!choices.length && !other) return { error: "Koşul için en az bir seçenek işaretleyin." };
      showIf = { questionId: parent.id, ratings: [], choices, other };
    }
  }

  return {
    data: {
      ...parsed.data,
      textEn: parsed.data.textEn || parsed.data.textTr,
      options,
      allowOther: choice && parsed.data.allowOther,
      singleChoice: choice && parsed.data.singleChoice,
      showIf,
      sectionId,
    },
  };
}

// How many points the rating questions of a section are answered on.
async function pointsOf(sectionId: string | null) {
  const section = sectionId ? await db.section.findUnique({ where: { id: sectionId }, select: { scaleId: true } }) : null;
  const scale = section?.scaleId ? await db.ratingScale.findUnique({ where: { id: section.scaleId }, select: { points: true } }) : null;
  return scale?.points.length ?? DEFAULT_SCALE.points.length;
}

export async function createQuestion(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readQuestion(formData, edition.id);
  if (!result.data) return fail(result.error!);
  const last = await db.question.findFirst({ where: { editionId: edition.id }, orderBy: { order: "desc" }, select: { order: true } });
  await db.question.create({ data: { ...result.data, editionId: edition.id, order: (last?.order ?? -1) + 1 } });
  return ok("Soru eklendi.");
}

export async function updateQuestion(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  if (!id.success) return fail("Soru bulunamadı.");
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readQuestion(formData, edition.id, id.data);
  if (!result.data) return fail(result.error!);

  // Questions shown only after an answer to this one: their conditions follow renamed options.
  // A change that would leave one without a condition (it would then show to everyone) is refused.
  const all = await db.question.findMany({ where: { editionId: edition.id }, orderBy: { order: "asc" } });
  const before = all.find((q) => q.id === id.data);
  if (!before) return fail("Soru bulunamadı.");
  const moved: { id: string; showIf: QuestionConditionData }[] = [];
  const broken: string[] = [];
  all.forEach((dep) => {
    const condition = dep.showIf?.questionId === id.data ? normalizeCondition(dep.showIf) : null;
    if (!condition) return;
    const next = remapCondition(condition, before, result.data);
    if (!next) broken.push(`“${dep.textTr.length > 50 ? `${dep.textTr.slice(0, 49)}…` : dep.textTr}”`);
    else if (JSON.stringify(next) !== JSON.stringify(condition)) moved.push({ id: dep.id, showIf: next });
  });
  if (broken.length) {
    return fail(`Bu değişiklik şu koşullu soruların bağlı olduğu seçeneği kaldırıyor: ${broken.join(", ")}. Önce onların koşulunu değiştirin veya kaldırın.`);
  }
  if (before.sectionId !== result.data.sectionId) {
    const lost = await brokenRatingConditions(edition.id, { questionSection: { questionId: id.data, sectionId: result.data.sectionId } });
    if (lost.length) return brokenMessage(lost);
  }
  await db.$transaction([
    db.question.updateMany({ where: { id: id.data, editionId: edition.id }, data: result.data }),
    ...moved.map((dep) => db.question.update({ where: { id: dep.id }, data: { showIf: dep.showIf } })),
  ]);
  return ok("Soru güncellendi.");
}

export async function deleteQuestion(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  if (!id.success) return fail("Soru bulunamadı.");
  // Answers already given keep the question text, so results stay readable.
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  // Questions shown only after an answer to this one would otherwise show to everyone.
  const all = await db.question.findMany({ where: { editionId: edition.id }, orderBy: { order: "asc" }, select: { showIf: true } });
  const dependents = all.flatMap((q, index) => (q.showIf?.questionId === id.data ? [index + 1] : []));
  if (dependents.length) {
    return fail(`${dependents.join(", ")}. soru bu soruya bağlı; önce o sorunun koşulunu kaldırın veya değiştirin.`);
  }
  await db.question.deleteMany({ where: { id: id.data, editionId: edition.id } });
  return ok("Soru silindi.");
}

// A copy of the question right below it, so a similar one is written by changing a few words.
export async function duplicateQuestion(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const all = await db.question.findMany({ where: { editionId: edition.id }, orderBy: { order: "asc" } });
  const index = all.findIndex((q) => q.id === text(formData, "id"));
  if (index < 0) return fail("Soru bulunamadı.");
  const { type, textTr, textEn, required, options, allowOther, singleChoice, showIf, sectionId } = all[index];
  await db.$transaction([
    ...all.map((q, i) => db.question.update({ where: { id: q.id }, data: { order: i <= index ? i : i + 1 } })),
    db.question.create({
      data: { type, textTr, textEn, required, options, allowOther, singleChoice, showIf, sectionId, editionId: edition.id, order: index + 1 },
    }),
  ]);
  return ok(`Soru ${index + 2}. sıraya kopyalandı.`);
}

// Chosen questions of another survey (or a sample) added to the end of this one; a condition
// stays only when the question it depends on comes along too.
export async function importQuestions(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const [source] = await resolveCopySources(viewer, text(formData, "from"));
  if (!source || source.id === edition.id) return fail("Kaynak anket bulunamadı.");
  const ids = formData.getAll("questionIds").map(String);
  if (!ids.length) return fail("En az bir soru seçin.");
  const added = await copyQuestions(source.id, edition.id, ids);
  return ok(`${added} soru eklendi.`);
}

export async function moveQuestion(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  const direction = formData.get("direction") === "up" ? -1 : 1;
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const [questions, sections] = await Promise.all([
    db.question.findMany({ where: { editionId: edition.id }, orderBy: { order: "asc" }, select: { id: true, sectionId: true } }),
    db.section.findMany({ where: { editionId: edition.id }, select: { id: true } }),
  ]);
  // Swapped with the next question above or below in the same section.
  const known = new Set(sections.map((section) => section.id));
  const part = (q: { sectionId: string | null }) => (q.sectionId && known.has(q.sectionId) ? q.sectionId : null);
  const index = questions.findIndex((q) => q.id === id);
  if (index < 0) return null;
  let target = index + direction;
  while (target >= 0 && target < questions.length && part(questions[target]) !== part(questions[index])) target += direction;
  if (target < 0 || target >= questions.length) return null;
  [questions[index], questions[target]] = [questions[target], questions[index]];
  await db.$transaction(questions.map((q, order) => db.question.update({ where: { id: q.id }, data: { order } })));
  revalidatePath("/admin", "layout");
  return null;
}

// Follow-up questions shown "when question X gets these points" that a change of scale would
// leave waiting for points the scale no longer has: they would never show again. A change is
// given as what it would be: a section's new scale, a scale's new size, a question's new
// section, a section removed (its questions go to the untitled part, on the built-in scale).
type ScaleChange = {
  sectionScale?: { sectionId: string; scaleId: string | null };
  scalePoints?: { scaleId: string; points: number };
  questionSection?: { questionId: string; sectionId: string | null };
  removedSection?: string;
};
async function brokenRatingConditions(editionId: string, change: ScaleChange) {
  const [questions, sections, scales] = await Promise.all([
    db.question.findMany({ where: { editionId }, orderBy: { order: "asc" } }),
    db.section.findMany({ where: { editionId }, select: { id: true, scaleId: true } }),
    db.ratingScale.findMany({ select: { id: true, points: true } }),
  ]);
  const scaleOf = new Map(sections.filter((x) => x.id !== change.removedSection).map((x) => [x.id, x.scaleId]));
  if (change.sectionScale) scaleOf.set(change.sectionScale.sectionId, change.sectionScale.scaleId);
  const size = new Map(scales.map((x) => [x.id, x.points.length]));
  if (change.scalePoints) size.set(change.scalePoints.scaleId, change.scalePoints.points);
  const pointsOfQuestion = (q: (typeof questions)[number]) => {
    const sectionId = change.questionSection?.questionId === q.id ? change.questionSection.sectionId : q.sectionId;
    const scaleId = sectionId ? scaleOf.get(sectionId) : null;
    return (scaleId && size.get(scaleId)) || DEFAULT_SCALE.points.length;
  };
  const byId = new Map(questions.map((q) => [q.id, q]));
  return questions.flatMap((q) => {
    const parent = q.showIf ? byId.get(q.showIf.questionId) : undefined;
    if (!parent || parent.type !== "RATING") return [];
    const points = pointsOfQuestion(parent);
    const lost = q.showIf!.ratings.filter((n) => n > points);
    if (!lost.length) return [];
    const short = (t: string) => (t.length > 50 ? `${t.slice(0, 49)}…` : t);
    return [`“${short(q.textTr)}” (“${short(parent.textTr)}” sorusunda ${lost.join(", ")} puan bekliyor; yeni ölçek ${points} puanlı)`];
  });
}
const brokenMessage = (broken: string[]) =>
  fail(`Bu değişiklik şu koşullu soruları hiç gösterilmez hâle getirir: ${broken.join("; ")}. Önce o soruların koşulunu değiştirin.`);

// ── Question sections (pages of a survey) ─────────────────────────────────────────────

const section = z.object({
  titleTr: z.string().min(2, "Bölüm başlığı (TR) gerekli.").max(200),
  titleEn: z.string().max(200),
  descriptionTr: z.string().max(1000),
  descriptionEn: z.string().max(1000),
});

async function readSection(formData: FormData) {
  const parsed = section.safeParse({
    titleTr: text(formData, "titleTr"),
    titleEn: text(formData, "titleEn"),
    descriptionTr: text(formData, "descriptionTr"),
    descriptionEn: text(formData, "descriptionEn"),
  });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const scaleId = text(formData, "scaleId") || null;
  if (scaleId && !(objectId.safeParse(scaleId).success && (await db.ratingScale.count({ where: { id: scaleId } })))) {
    return { error: "Puan ölçeği bulunamadı." };
  }
  const { titleTr, titleEn, descriptionTr, descriptionEn } = parsed.data;
  return {
    data: {
      titleTr,
      titleEn: titleEn || titleTr,
      descriptionTr: descriptionTr || null,
      descriptionEn: descriptionEn || descriptionTr || null,
      scaleId,
    },
  };
}

export async function createSection(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readSection(formData);
  if (!result.data) return fail(result.error!);
  const last = await db.section.findFirst({ where: { editionId: edition.id }, orderBy: { order: "desc" }, select: { order: true } });
  await db.section.create({ data: { ...result.data, editionId: edition.id, order: (last?.order ?? -1) + 1 } });
  return ok("Soru bölümü eklendi.");
}

export async function updateSection(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const result = await readSection(formData);
  if (!result.data) return fail(result.error!);
  const id = text(formData, "id");
  if (!objectId.safeParse(id).success) return fail("Soru bölümü bulunamadı.");
  const lost = await brokenRatingConditions(edition.id, { sectionScale: { sectionId: id, scaleId: result.data.scaleId } });
  if (lost.length) return brokenMessage(lost);
  const { count } = await db.section.updateMany({ where: { id, editionId: edition.id }, data: result.data });
  return count ? ok("Soru bölümü kaydedildi.") : fail("Soru bölümü bulunamadı.");
}

// Its questions stay, in the first, untitled part.
export async function deleteSection(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const id = text(formData, "id");
  if (!objectId.safeParse(id).success) return fail("Soru bölümü bulunamadı.");
  const lost = await brokenRatingConditions(edition.id, { removedSection: id });
  if (lost.length) return brokenMessage(lost);
  await db.$transaction([
    db.question.updateMany({ where: { editionId: edition.id, sectionId: id }, data: { sectionId: null } }),
    db.section.deleteMany({ where: { id, editionId: edition.id } }),
  ]);
  return ok("Soru bölümü silindi; soruları bölümsüz kısma taşındı.");
}

export async function moveSection(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const sections = await db.section.findMany({ where: { editionId: edition.id }, orderBy: { order: "asc" }, select: { id: true } });
  const index = sections.findIndex((item) => item.id === text(formData, "id"));
  const target = index + (formData.get("direction") === "up" ? -1 : 1);
  if (index < 0 || target < 0 || target >= sections.length) return null;
  [sections[index], sections[target]] = [sections[target], sections[index]];
  await db.$transaction(sections.map((item, order) => db.section.update({ where: { id: item.id }, data: { order } })));
  revalidatePath("/admin", "layout");
  return null;
}

// ── Rating scales (shared by every survey) ──────────────────────────────────────────

const scale = z.object({
  name: z.string().min(2, "Ölçek adı gerekli.").max(80),
  hintTr: z.string().max(300),
  hintEn: z.string().max(300),
});

// Points come as rows from the lowest (1) up, like choice options.
function readScale(formData: FormData) {
  const parsed = scale.safeParse({ name: text(formData, "name"), hintTr: text(formData, "hintTr"), hintEn: text(formData, "hintEn") });
  if (!parsed.success) return { error: firstError(parsed.error) };
  const points = readOptions(formData);
  if (points.length < MIN_POINTS || points.length > MAX_POINTS) {
    return { error: `Ölçekte ${MIN_POINTS} ile ${MAX_POINTS} arasında puan olmalı.` };
  }
  const { name, hintTr, hintEn } = parsed.data;
  return { data: { name, hintTr: hintTr || DEFAULT_SCALE.hint.tr, hintEn: hintEn || hintTr || DEFAULT_SCALE.hint.en, points } };
}

// A scale used by a survey this admin does not see is changed only by a superadmin.
async function scaleLocked(viewer: Viewer, scaleId: string) {
  if (isSuper(viewer)) return false;
  const editionIds = (await db.section.findMany({ where: { scaleId }, select: { editionId: true } })).map((item) => item.editionId);
  const editions = await Promise.all([...new Set(editionIds)].map((id) => getEdition(id)));
  return editions.some((edition) => edition && !canSee(viewer, edition.event, edition));
}

export async function createScale(_: ActionState, formData: FormData) {
  await requireAdmin();
  const result = readScale(formData);
  if (!result.data) return fail(result.error!);
  await db.ratingScale.create({ data: result.data });
  return ok("Puan ölçeği eklendi.");
}

export async function updateScale(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const id = text(formData, "id");
  if (!objectId.safeParse(id).success) return fail("Puan ölçeği bulunamadı.");
  const result = readScale(formData);
  if (!result.data) return fail(result.error!);
  if (await scaleLocked(viewer, id)) return fail("Bu ölçeği göremediğiniz bir anket de kullanıyor; değiştirmek için bir süper admine başvurun.");
  const users = [...new Set((await db.section.findMany({ where: { scaleId: id }, select: { editionId: true } })).map((x) => x.editionId))];
  for (const editionId of users) {
    const lost = await brokenRatingConditions(editionId, { scalePoints: { scaleId: id, points: result.data.points.length } });
    if (lost.length) return brokenMessage(lost);
  }
  const { count } = await db.ratingScale.updateMany({ where: { id }, data: result.data });
  return count ? ok("Puan ölçeği kaydedildi.") : fail("Puan ölçeği bulunamadı.");
}

export async function deleteScale(_: ActionState, formData: FormData) {
  await requireAdmin();
  const id = text(formData, "id");
  if (!objectId.safeParse(id).success) return fail("Puan ölçeği bulunamadı.");
  const used = await db.section.count({ where: { scaleId: id } });
  if (used) return fail(`Bu ölçeği ${used} soru bölümü kullanıyor; önce o bölümlere başka ölçek seçin.`);
  await db.ratingScale.deleteMany({ where: { id } });
  return ok("Puan ölçeği silindi.");
}

// ── Admin users ─────────────────────────────────────────────────────────────────────

const user = z.object({
  name: z.string().min(2, "Ad soyad gerekli.").max(100),
  email: z.email("Geçerli bir e-posta adresi girin."),
  password: z.string(),
});

const isDuplicateEmail = (error: unknown) => (error as { code?: string })?.code === "P2002";

// Role and boxes from the user form. Only superadmins hand out the superadmin role; an admin
// gives only boxes of their own. An admin never gets the samples box (everyone copies from it
// anyway); for a superadmin the boxes are the ones shown in their lists (access.ts shownTo).
// keepRole: a superadmin changing the boxes they see, never their own role.
async function readRights(viewer: Viewer, formData: FormData, keepRole?: "SUPERADMIN") {
  const role = keepRole ?? (isSuper(viewer) && formData.get("role") === "SUPERADMIN" ? "SUPERADMIN" : "ADMIN");
  const boxes = await db.department.findMany({ select: { id: true, kind: true } });
  const departmentIds = [...new Set(formData.getAll("departmentIds").map(String))].filter(
    (id) =>
      boxes.some((box) => box.id === id && (role === "SUPERADMIN" || box.kind !== "SAMPLES")) &&
      (isSuper(viewer) || viewer.departmentIds.includes(id)),
  );
  if (role === "ADMIN" && departmentIds.length === 0) return { error: "En az bir bölüm seçin." };
  return { data: { role, departmentIds } as const };
}

const isLastSuperadmin = async (target: { role?: "SUPERADMIN" | "ADMIN" | null }) =>
  roleOf(target) === "SUPERADMIN" && (await db.user.count({ where: { role: "SUPERADMIN" } })) <= 1;

export async function createUser(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const parsed = user.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email").toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return fail(firstError(parsed.error));
  if (parsed.data.password.length < 8) return fail("Şifre en az 8 karakter olmalı.");
  const rights = await readRights(viewer, formData);
  if (!rights.data) return fail(rights.error!);
  try {
    await db.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash: await bcrypt.hash(parsed.data.password, 10),
        ...rights.data,
      },
    });
  } catch (error) {
    if (isDuplicateEmail(error)) return fail("Bu e-posta adresiyle bir yönetici zaten var.");
    throw error;
  }
  revalidatePath("/admin", "layout"); // the lists, the menu and its year picker
  return ok("Yönetici eklendi.");
}

// Changes an admin. Everyone changes their own name, e-mail and password here, never their own
// role; a superadmin also chooses here which boxes their lists show.
export async function updateUser(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  const target = id.success ? await db.user.findUnique({ where: { id: id.data } }) : null;
  const self = target?.id === viewer.id;
  if (!target || (!self && !canManageUser(viewer, target))) return fail("Yönetici bulunamadı.");
  const parsed = user.safeParse({
    name: text(formData, "name"),
    email: text(formData, "email").toLowerCase(),
    password: String(formData.get("password") ?? ""),
  });
  if (!parsed.success) return fail(firstError(parsed.error));
  // Only the admin themselves or a superadmin changes an e-mail or password: otherwise an admin
  // could sign in as a colleague and see the years kept from them.
  const own = self || isSuper(viewer);
  const { password: newPassword, ...fields } = parsed.data;
  const password = own ? newPassword : "";
  const data = own ? fields : { name: fields.name };
  if (password && password.length < 8) return fail("Yeni şifre en az 8 karakter olmalı.");
  const rights = !self ? await readRights(viewer, formData) : isSuper(viewer) ? await readRights(viewer, formData, "SUPERADMIN") : null;
  if (rights && !rights.data) return fail(rights.error!);
  if (rights?.data.role === "ADMIN" && (await isLastSuperadmin(target))) return fail("Son süper admin admin yapılamaz.");
  try {
    await db.user.update({
      where: { id: target.id },
      data: { ...data, ...rights?.data, ...(password && { passwordHash: await bcrypt.hash(password, 10) }) },
    });
  } catch (error) {
    if (isDuplicateEmail(error)) return fail("Bu e-posta adresiyle bir yönetici zaten var.");
    throw error;
  }
  // A new password ends every session of that admin, including this one.
  if (password && self) await signOut({ redirectTo: "/admin/login" });
  revalidatePath("/admin", "layout"); // the lists, the menu and its year picker
  return ok(password ? "Bilgiler ve şifre güncellendi." : "Bilgiler güncellendi.");
}

// Superadmins remove anyone (but the last superadmin); admins only the admins they manage.
export async function deleteUser(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  const target = id.success ? await db.user.findUnique({ where: { id: id.data } }) : null;
  const self = target?.id === viewer.id;
  if (!target || (!self && !canManageUser(viewer, target))) return fail("Yönetici bulunamadı.");
  if (await isLastSuperadmin(target)) return fail("Son süper admin silinemez; önce başka bir süper admin ekleyin.");
  await db.user.delete({ where: { id: target.id } }).catch(() => null);
  if (self) await signOut({ redirectTo: "/admin/login" });
  revalidatePath("/admin", "layout"); // the lists, the menu and its year picker
  return ok("Yönetici silindi.");
}

// ── Boxes (departments): superadmins only ─────────────────────────────────────────────

// The site creates these two on start (src/lib/bootstrap.ts), so deleting them would not last.
const BUILT_IN_EVENTS = ["confdsa", "dsatalks"];

const departmentName = z.string().min(2, "Bölüm adı gerekli.").max(80, "Bölüm adı çok uzun.");

export async function createDepartment(_: ActionState, formData: FormData) {
  if (!isSuper(await requireAdmin())) return fail("Bölümleri yalnızca süper adminler yönetir.");
  const name = departmentName.safeParse(text(formData, "name"));
  if (!name.success) return fail(firstError(name.error));
  await db.department.create({ data: { name: name.data, kind: "COURSES" } });
  return ok(`${name.data} eklendi.`);
}

export async function renameDepartment(_: ActionState, formData: FormData) {
  if (!isSuper(await requireAdmin())) return fail("Bölümleri yalnızca süper adminler yönetir.");
  const id = objectId.safeParse(text(formData, "id"));
  const name = departmentName.safeParse(text(formData, "name"));
  const box = id.success ? await db.department.findUnique({ where: { id: id.data } }) : null;
  if (!box || box.kind !== "COURSES") return fail("Bölüm bulunamadı.");
  if (!name.success) return fail(firstError(name.error));
  await db.department.update({ where: { id: box.id }, data: { name: name.data } });
  return ok("Bölüm adı kaydedildi.");
}

// Removes a course department with all its courses, surveys, questions, sessions and responses,
// and strips it from every admin who had it. System boxes (EVENTS, SAMPLES) stay.
export async function deleteDepartment(_: ActionState, formData: FormData) {
  if (!isSuper(await requireAdmin())) return fail("Bölümleri yalnızca süper adminler yönetir.");
  const id = objectId.safeParse(text(formData, "id"));
  const box = id.success ? await db.department.findUnique({ where: { id: id.data } }) : null;
  if (!box) return fail("Bölüm bulunamadı.");
  if (box.kind !== "COURSES") return fail("Bu bölüm silinemez.");
  const events = await db.event.findMany({ where: { departmentId: box.id }, select: { id: true, slug: true } });
  if (events.some((event) => BUILT_IN_EVENTS.includes(event.slug))) {
    return fail("Sitenin kendi etkinliklerini içeren bölüm silinemez.");
  }
  const eventIds = events.map((event) => event.id);
  const editionIds = eventIds.length
    ? (await db.edition.findMany({ where: { eventId: { in: eventIds } }, select: { id: true } })).map((e) => e.id)
    : [];
  const holders = await db.user.findMany({ where: { departmentIds: { has: box.id } }, select: { id: true, departmentIds: true } });
  await db.$transaction([
    ...(editionIds.length
      ? [
          db.response.deleteMany({ where: { editionId: { in: editionIds } } }),
          db.question.deleteMany({ where: { editionId: { in: editionIds } } }),
          db.section.deleteMany({ where: { editionId: { in: editionIds } } }),
          db.surveySession.deleteMany({ where: { editionId: { in: editionIds } } }),
          db.edition.deleteMany({ where: { id: { in: editionIds } } }),
        ]
      : []),
    ...(eventIds.length ? [db.event.deleteMany({ where: { id: { in: eventIds } } })] : []),
    ...holders.map((holder) =>
      db.user.update({ where: { id: holder.id }, data: { departmentIds: holder.departmentIds.filter((d) => d !== box.id) } }),
    ),
    db.department.delete({ where: { id: box.id } }),
  ]);
  const jar = await cookies();
  const chosen = jar.get(ADMIN_EDITION_COOKIE)?.value;
  if (chosen && editionIds.includes(chosen)) jar.delete({ name: ADMIN_EDITION_COOKIE, path: "/admin" });
  revalidatePath("/", "layout");
  return ok(`${box.name} silindi.`);
}

// ── Responses ───────────────────────────────────────────────────────────────────────

export async function resendCertificate(_: ActionState, formData: FormData) {
  const id = objectId.safeParse(text(formData, "id"));
  const response = id.success ? await db.response.findUnique({ where: { id: id.data } }) : null;
  const edition = response && (await visibleEdition(response.editionId));
  if (!response || !edition) return fail("Yanıt bulunamadı.");
  if (response.emailStatus === "anonymous") return fail("Anonim yanıta sertifika verilemez.");
  // Certificates off for the year: nobody gets one, not even by hand.
  if (!certificatesOn(edition)) {
    return fail("Bu yıl için sertifika kapalı. Önce Anket Ayarları → Sertifika'dan açın.");
  }
  await queueCertificateMail(response.id);
  return ok(`Sertifika ${response.email} adresine gönderilmek üzere sıraya alındı.`);
}

export async function resendFailedCertificates(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  const count = await requeueFailedMails(edition.id);
  return ok(count ? `${count} başarısız e-posta yeniden sıraya alındı.` : "Başarısız e-posta yok.");
}

export async function deleteResponse(_: ActionState, formData: FormData) {
  const id = objectId.safeParse(text(formData, "id"));
  const response = id.success ? await db.response.findUnique({ where: { id: id.data }, select: { id: true, editionId: true } }) : null;
  if (!response || !(await visibleEdition(response.editionId))) return fail("Yanıt bulunamadı.");
  await db.response.delete({ where: { id: response.id } }).catch(() => null);
  revalidatePath("/admin", "layout");
  redirect("/admin/responses");
}

export async function logout() {
  await signOut({ redirectTo: "/admin/login" });
}

// ── Content of the chosen year (texts, details, speakers, committees, pages) ────────────

const CONTENT_KEYS = ["messages", "site", "speakers", "committees", "pages", "album", "sponsors"];

export async function saveContent(_: ActionState, formData: FormData) {
  await requireAdmin();
  const raw = String(formData.get("content") ?? "");
  if (raw.length > 4_000_000) return fail("İçerik çok büyük; kaydedilemedi.");
  let content: unknown;
  try {
    content = JSON.parse(raw);
  } catch {
    return fail("İçerik okunamadı; sayfayı yenileyip tekrar deneyin.");
  }
  if (typeof content !== "object" || content === null || Array.isArray(content)) return fail("İçerik okunamadı.");
  // The whole tree is stored (not only the changes), so this year keeps exactly these texts
  // even when the defaults in the code change later.
  const clean = Object.fromEntries(Object.entries(content).filter(([key]) => CONTENT_KEYS.includes(key)));
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  // shortcut: check and write are two steps; two saves in the same millisecond could still both
  // pass. Enough for a few admins; a version field updated with a filter would close it.
  if (text(formData, "version") !== contentVersion(edition.content)) {
    return fail(
      "Bu yılın içeriği siz sayfayı açtıktan sonra başka bir yerde değişti (başka bir sekme ya da yönetici). Üzerine yazmamak için kaydedilmedi: değişikliklerinizi not alın, sayfayı yenileyin ve yeniden yapın.",
    );
  }
  await db.edition.update({ where: { id: edition.id }, data: { content: clean } });
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, message: `${editionLabel(edition)} içeriği kaydedildi.`, version: contentVersion(clean) };
}

// Back to the defaults of the code (everything saved for this year is dropped).
export async function resetContent(_: ActionState, formData: FormData) {
  await requireAdmin();
  const edition = await formEdition(formData);
  if (!edition) return YEAR_CHANGED;
  await db.edition.update({ where: { id: edition.id }, data: { content: {} } });
  revalidatePath("/", "layout");
  return ok("İçerik varsayılanlara döndürüldü.");
}

// ── Events and their years ─────────────────────────────────────────────────────────────

const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Kısa ad küçük harf, rakam ve tire olmalı (ör. veri-gunleri).").max(40);
const prefixSchema = z.string().regex(/^[A-Z0-9]{2,8}$/, "Sertifika öneki 2–8 büyük harf veya rakam olmalı (ör. DSAT).");
const yearSchema = z.coerce.number().int().min(2000, "Geçerli bir yıl yazın.").max(2100, "Geçerli bir yıl yazın.");


const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const hasContent = (content: unknown) => isPlainObject(content) && Object.keys(content).length > 0;

async function chooseEdition(id: string) {
  (await cookies()).set(ADMIN_EDITION_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/admin", maxAge: 60 * 60 * 24 * 365 });
}

type CopyFlags = { texts: boolean; speakers: boolean; committees: boolean; questions: boolean; survey: boolean };

// Resolves a copy selector value: either "year:<eventId>:<year>" (all surveys of that year)
// or a single edition ObjectId. Only years the admin sees count, and every sample survey.
async function resolveCopySources(viewer: Viewer, raw: string): Promise<EditionWithEvent[]> {
  if (!raw) return [];
  const yearMatch = /^year:([a-f0-9]{24}):(\d{4})$/.exec(raw);
  const eventId = yearMatch ? yearMatch[1] : (await getEdition(raw))?.eventId;
  const event = eventId ? await db.event.findUnique({ where: { id: eventId } }) : null;
  if (!event) return [];
  const editions = yearMatch
    ? await db.edition.findMany({ where: { eventId: event.id, year: Number(yearMatch[2]) }, orderBy: { createdAt: "asc" } })
    : await db.edition.findMany({ where: { id: raw } });
  const box = event.departmentId ? await db.department.findUnique({ where: { id: event.departmentId } }) : null;
  return editions
    .filter((edition) => box?.kind === "SAMPLES" || canSee(viewer, event, edition))
    .map((edition) => ({ ...edition, event }));
}

// "Kimler görebilir" of a form: everyone of the box (but those ticked) or only those ticked.
async function readAccess(viewer: Viewer, formData: FormData, departmentId: string | null) {
  const members = departmentId ? await boxMembers(departmentId) : [];
  return accessList(
    viewer,
    formData.get("accessMode") === "selected",
    formData.getAll("accessUserIds").map(String),
    members.map((member) => member.id),
  );
}

// The admins of a box (superadmins see everything anyway and are never on a list).
async function boxMembers(departmentId: string) {
  const users = await db.user.findMany({ where: { departmentIds: { has: departmentId } }, select: { id: true, role: true } });
  return users.filter((user) => roleOf(user) === "ADMIN");
}

// Removes years made by a copy that failed half-way, with their questions and sessions.
async function dropEditions(ids: string[]) {
  if (!ids.length) return;
  await db.$transaction([
    db.question.deleteMany({ where: { editionId: { in: ids } } }),
    db.section.deleteMany({ where: { editionId: { in: ids } } }),
    db.surveySession.deleteMany({ where: { editionId: { in: ids } } }),
    db.edition.deleteMany({ where: { id: { in: ids } } }),
  ]);
}

// only: copy just these questions, after the ones the target already has. Returns how many.
async function copyQuestions(sourceEditionId: string, targetEditionId: string, only?: string[]) {
  const questions = (await db.question.findMany({ where: { editionId: sourceEditionId }, orderBy: { order: "asc" } })).filter(
    (q) => !only || only.includes(q.id),
  );
  const last = await db.question.findFirst({ where: { editionId: targetEditionId }, orderBy: { order: "desc" }, select: { order: true } });
  const start = (last?.order ?? -1) + 1;
  // The sections of the copied questions come along; one the target already has (same title) is reused.
  const [sourceSections, targetSections] = await Promise.all([
    db.section.findMany({ where: { editionId: sourceEditionId }, orderBy: { order: "asc" } }),
    db.section.findMany({ where: { editionId: targetEditionId }, orderBy: { order: "asc" } }),
  ]);
  const sectionMap = new Map<string, string>();
  let nextOrder = (targetSections.at(-1)?.order ?? -1) + 1;
  for (const item of sourceSections) {
    if (!questions.some((q) => q.sectionId === item.id)) continue;
    const same = targetSections.find((t) => t.titleTr === item.titleTr);
    const id =
      same?.id ??
      (
        await db.section.create({
          data: {
            editionId: targetEditionId,
            order: nextOrder++,
            titleTr: item.titleTr,
            titleEn: item.titleEn,
            descriptionTr: item.descriptionTr,
            descriptionEn: item.descriptionEn,
            scaleId: item.scaleId,
          },
          select: { id: true },
        })
      ).id;
    sectionMap.set(item.id, id);
  }
  // Copy questions first so we know each new ID, then remap conditional showIf references.
  const idMap = new Map<string, string>();
  for (const [index, q] of questions.entries()) {
    const created = await db.question.create({
      data: {
        editionId: targetEditionId,
        order: start + index,
        type: q.type,
        textTr: q.textTr,
        textEn: q.textEn,
        required: q.required,
        options: q.options,
        allowOther: q.allowOther,
        singleChoice: q.singleChoice,
        sectionId: (q.sectionId && sectionMap.get(q.sectionId)) || null,
      },
      select: { id: true },
    });
    idMap.set(q.id, created.id);
  }
  for (const q of questions) {
    if (!q.showIf) continue;
    const newId = idMap.get(q.id);
    const newParentId = idMap.get(q.showIf.questionId);
    if (!newId || !newParentId) continue;
    await db.question.update({
      where: { id: newId },
      data: { showIf: { ...q.showIf, questionId: newParentId } },
    });
  }
  return questions.length;
}

async function cloneOneEdition({
  source,
  targetEvent,
  year,
  label,
  surveySlug,
  copy,
  access,
  participantOverride,
}: {
  source: EditionWithEvent;
  targetEvent: Event;
  year: number;
  label: string | null;
  surveySlug: string | null;
  copy: CopyFlags;
  access: { accessSelected: boolean; accessUserIds: string[] };
  participantOverride?: Participants | null;
}) {
  const conference = source.event.template === "CONFERENCE";
  const resolved = (conference ? conferenceContent(source) : eventContent(source)) as Record<string, unknown>;
  if (!hasContent(source.content)) {
    await db.edition.update({ where: { id: source.id }, data: { content: JSON.parse(JSON.stringify(resolved)) } });
  }

  const crossEvent = source.eventId !== targetEvent.id;
  const content: Record<string, unknown> = {};
  if (copy.texts) {
    const messages = JSON.parse(JSON.stringify(resolved.messages)) as Record<string, Record<string, unknown>>;
    if (crossEvent && messages?.meta) {
      messages.meta = { ...messages.meta, name: { tr: targetEvent.name, en: targetEvent.name } };
    }
    content.messages = messages;
    content.site = resolved.site;
    if (conference) content.pages = resolved.pages;
  }
  content.speakers = copy.speakers ? resolved.speakers : [];
  if (copy.committees) content.committees = resolved.committees;

  const survey = copy.survey
    ? {
        mode: source.mode,
        eventName: crossEvent ? targetEvent.name : source.eventName,
        speakersText: crossEvent ? "" : source.speakersText,
        eventDateTr: source.eventDateTr,
        eventDateEn: source.eventDateEn,
        venueTr: source.venueTr,
        venueEn: source.venueEn,
        certificateDate: source.certificateDate,
        certificateLogo: source.certificateLogo,
        showEventName: source.showEventName,
        showSpeaker: source.showSpeaker,
        showDateTime: source.showDateTime,
        showVenue: source.showVenue,
      }
    : { eventName: targetEvent.name, speakersText: "", eventDateTr: "", eventDateEn: "", venueTr: "", venueEn: "", certificateDate: "" };

  const participants = participantOverride ?? {
    anonymous: source.anonymous,
    fullyAnonymous: source.fullyAnonymous,
    emailDomains: source.emailDomains,
    certificates: source.certificates,
  };

  const edition = await db.edition.create({
    data: {
      eventId: targetEvent.id,
      year,
      label,
      surveySlug,
      content: JSON.parse(JSON.stringify(content)),
      ...survey,
      ...participants,
      ...access,
    },
  });

  try {
    if (copy.questions) await copyQuestions(source.id, edition.id);
    else await seedQuestions(edition.id);
  } catch (error) {
    await dropEditions([edition.id]);
    throw error;
  }
  return edition;
}

// A new event (always the one-page event template), with its first year and either the default
// texts/questions or copies from an existing event/course year or survey.
export async function createEvent(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const parsed = z
    .object({ name: z.string().min(2, "Etkinlik adı gerekli.").max(60), slug: slugSchema, prefix: prefixSchema, year: yearSchema })
    .safeParse({
      name: text(formData, "name"),
      // Left empty (the samples page): made from the name.
      slug: text(formData, "slug").toLowerCase() || slugify(text(formData, "name")),
      prefix: text(formData, "prefix").toUpperCase() || prefixOf(text(formData, "name")),
      year: text(formData, "year"),
    });
  if (!parsed.success) return fail(firstError(parsed.error));
  const { name, slug, prefix, year } = parsed.data;
  if (slug === "confdsa" || (await db.event.findUnique({ where: { slug } }))) return fail("Bu kısa adla bir etkinlik zaten var.");

  const boxId = text(formData, "departmentId");
  const box = objectId.safeParse(boxId).success ? await db.department.findUnique({ where: { id: boxId } }) : null;
  if (!box || !canCreateIn(viewer, box)) return fail("Bir bölüm seçin.");

  const copyFrom = text(formData, "copyFrom");
  const sources = copyFrom ? await resolveCopySources(viewer, copyFrom) : [];
  if (copyFrom && !sources.length) return fail("Kopyalanacak etkinlik veya anket bulunamadı.");
  if (sources.length && sources[0].event.template !== "EVENT") {
    return fail("Konferans şablonundan etkinlik kopyalanamaz.");
  }

  // Multiple surveys in the same year require a survey-only course event; so does a course box.
  const surveyOnly = formData.get("surveyOnly") === "on" || sources.length > 1 || box.kind !== "EVENTS";
  // Only a course box opens a course; a survey-only event of the events box stays an event.
  const course = surveyOnly && box.kind === "COURSES";
  const access = await readAccess(viewer, formData, box.id);
  const copyParticipants = sources.length > 0 && formData.get("copyParticipants") === "on";
  const participants = copyParticipants ? null : participantsOf(formData);
  if (participants && "error" in participants) return fail(participants.error);

  const last = await db.event.findFirst({ orderBy: { order: "desc" }, select: { order: true } });
  const event = await db.event.create({
    data: {
      slug,
      name,
      template: "EVENT",
      certificatePrefix: prefix,
      currentYear: year,
      order: (last?.order ?? 0) + 1,
      surveyOnly,
      departmentId: box.id,
    },
  });
  // A copy that fails half-way leaves no half-made event behind.
  try {
    if (sources.length > 0) {
      const copy: CopyFlags = {
        texts: formData.get("copyTexts") === "on",
        questions: formData.get("copyQuestions") === "on",
        survey: formData.get("copySurvey") === "on",
        speakers: false,
        committees: !surveyOnly && formData.get("copyCommittees") === "on",
      };
      const isWholeYear = copyFrom.startsWith("year:");
      const created = [];
      for (const src of sources) {
        const edition = await cloneOneEdition({
          source: src,
          targetEvent: event,
          year,
          label: src.label,
          surveySlug: isWholeYear ? src.surveySlug : null,
          copy,
          access,
          participantOverride: participants ? participants.data : null,
        });
        created.push(edition);
      }
      await chooseEdition(created[0].id);
      revalidatePath("/", "layout");
      return ok(
        created.length > 1
          ? `${name} ${year} (${created.length} anket) kopyalanarak oluşturuldu ve panelde seçildi.`
          : `${editionLabel({ ...created[0], event })} kopyalanarak oluşturuldu ve panelde seçildi.`,
      );
    }

    // Starts from the texts of the event template with its own name and no speakers yet.
    const content = eventDefaults();
    const messages = content.messages as Record<string, Record<string, unknown>>;
    messages.meta = { ...messages.meta, name: { tr: name, en: name } };
    // A course's survey reads as a course evaluation.
    if (course) {
      const survey = messages.survey as Record<string, unknown> & { noCertificate: Record<string, unknown> };
      messages.survey = {
        ...survey,
        title: { tr: "DERS DEĞERLENDİRME ANKETİ", en: "COURSE EVALUATION SURVEY" },
        intro: {
          tr: "Dersi değerlendirin; katılım sertifikanız hemen hazırlansın ve e-posta adresinize gönderilsin.",
          en: "Evaluate the course; your certificate of participation is prepared at once and sent to your e-mail address.",
        },
        noCertificate: {
          ...survey.noCertificate,
          intro: {
            tr: "Görüşleriniz dersi geliştirmemize yardımcı olur. Anketi doldurduğunuz için şimdiden teşekkür ederiz.",
            en: "Your feedback helps us improve the course. Thank you in advance for completing the survey.",
          },
          privacy: {
            tr: "Bilgileriniz yalnızca dersin değerlendirilmesi için kullanılır.",
            en: "Your details are used only to evaluate the course.",
          },
        },
      };
    }
    const edition = await db.edition.create({
      data: {
        eventId: event.id,
        year,
        content: JSON.parse(JSON.stringify({ ...content, messages, speakers: [] })),
        // A course survey usually gives no certificate; it can be switched on in Anket Ayarları.
        ...(course && { certificates: false, showSpeaker: false, showDateTime: false, showVenue: false }),
        ...(participants ? participants.data : {}),
        ...access,
        eventName: name,
        speakersText: "",
        eventDateTr: "",
        eventDateEn: "",
        venueTr: "",
        venueEn: "",
        certificateDate: "",
      },
    });
    await seedQuestions(edition.id);
    await chooseEdition(edition.id);
    return ok(`${name} ${year} oluşturuldu ve panelde seçildi. Metinleri İçerik sayfasından düzenleyin.`);
  } catch (error) {
    await dropEditions((await db.edition.findMany({ where: { eventId: event.id }, select: { id: true } })).map((e) => e.id));
    await db.event.delete({ where: { id: event.id } });
    throw error;
  }
}

// A new year of an event, or (for survey-only events such as courses) an additional named survey
// (or a full year of surveys) copied from the same or another event/course.
export async function createEdition(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const rawSource = text(formData, "sourceId");
  const sources = await resolveCopySources(viewer, rawSource);
  if (!sources.length) return fail("Kopyalanacak kayıt bulunamadı.");

  const targetIdRaw = text(formData, "targetEventId");
  const targetEvent = objectId.safeParse(targetIdRaw).success ? await db.event.findUnique({ where: { id: targetIdRaw } }) : null;
  const targetYears = targetEvent ? await db.edition.findMany({ where: { eventId: targetEvent.id } }) : [];
  if (!targetEvent || !canManageEvent(viewer, targetEvent, targetYears)) return fail("Hedef etkinlik bulunamadı.");
  const access = await readAccess(viewer, formData, targetEvent.departmentId ?? null);
  if (sources[0].event.template !== targetEvent.template) {
    return fail("Farklı şablonlar arasında kopyalama yapılamaz.");
  }

  const year = yearSchema.safeParse(text(formData, "year"));
  if (!year.success) return fail(firstError(year.error));

  const sameYear = await db.edition.findMany({
    where: { eventId: targetEvent.id, year: year.data },
    select: { id: true, surveySlug: true },
  });

  const copy = (key: string) => formData.get(key) === "on";
  const copyFlags: CopyFlags = {
    texts: copy("texts"),
    speakers: copy("speakers"),
    committees: copy("committees"),
    questions: copy("questions"),
    survey: copy("survey"),
  };

  const isCourse = targetEvent.surveyOnly === true;
  const isWholeYear = rawSource.startsWith("year:");

  if (isWholeYear) {
    if (!isCourse && sources.length > 1) {
      return fail("Aynı yılda birden fazla anket yalnızca “Yalnızca anket” olan kayıtlara kopyalanabilir.");
    }
    const existingSlugs = new Set(sameYear.map((e) => e.surveySlug ?? ""));
    const collision = sources.find((src) => existingSlugs.has(src.surveySlug ?? ""));
    if (collision) {
      return fail(
        collision.surveySlug
          ? `${targetEvent.name} ${year.data} için “${collision.surveySlug}” adresli bir anket zaten var.`
          : `${targetEvent.name} ${year.data} için ana anket zaten var.`,
      );
    }
    const created = [];
    try {
      for (const src of sources) {
        const edition = await cloneOneEdition({
          source: src,
          targetEvent,
          year: year.data,
          label: isCourse ? src.label : null,
          surveySlug: isCourse ? src.surveySlug : null,
          copy: copyFlags,
          access,
        });
        created.push(edition);
      }
    } catch (error) {
      await dropEditions(created.map((e) => e.id));
      throw error;
    }
    if (copy("makeCurrent")) await db.event.update({ where: { id: targetEvent.id }, data: { currentYear: year.data } });
    await chooseEdition(created[0].id);
    revalidatePath("/", "layout");
    return ok(`${targetEvent.name} ${year.data} için ${created.length} anket kopyalandı ve panelde seçildi.`);
  }

  const source = sources[0];
  const rawLabel = isCourse ? text(formData, "label").slice(0, 60) : "";
  const label = isCourse ? rawLabel || (source.eventId !== targetEvent.id ? source.label : null) : null;
  let surveySlug: string | null = null;

  if (!isCourse) {
    if (sameYear.length > 0) return fail(`${targetEvent.name} ${year.data} zaten var.`);
  } else {
    const rawSlug = text(formData, "surveySlug").toLowerCase();
    if (sameYear.length > 0) {
      // Another survey already exists in this year: give this one its own URL slug.
      const candidate = rawSlug || (source.eventId !== targetEvent.id && source.surveySlug ? source.surveySlug : "") || (label ? slugify(label) : "");
      if (!candidate) return fail("Aynı yılda yeni anket açmak için anket adı veya kısa adres yazın.");
      const parsedSlug = slugSchema.safeParse(candidate);
      if (!parsedSlug.success) return fail(firstError(parsedSlug.error));
      if (sameYear.some((e) => e.surveySlug === parsedSlug.data)) {
        return fail(`${targetEvent.name} ${year.data} için “${parsedSlug.data}” adresli bir anket zaten var.`);
      }
      surveySlug = parsedSlug.data;
    } else if (rawSlug) {
      const parsedSlug = slugSchema.safeParse(rawSlug);
      if (!parsedSlug.success) return fail(firstError(parsedSlug.error));
      surveySlug = parsedSlug.data;
    }
  }

  const edition = await cloneOneEdition({
    source,
    targetEvent,
    year: year.data,
    label,
    surveySlug,
    copy: copyFlags,
    access,
  });
  if (copy("makeCurrent")) await db.event.update({ where: { id: targetEvent.id }, data: { currentYear: year.data } });
  await chooseEdition(edition.id);
  revalidatePath("/", "layout");
  return ok(`${editionLabel({ ...edition, event: targetEvent })} oluşturuldu ve panelde seçildi.`);
}

// Sets or clears the display name (label) of a survey-only edition (e.g. "Ara Dönem", "Dönem Sonu").
export async function renameEdition(_: ActionState, formData: FormData) {
  const edition = await visibleEdition(text(formData, "id"));
  if (!edition) return fail("Anket bulunamadı.");
  if (!edition.event.surveyOnly) return fail("Yalnızca “Yalnızca anket” olan kayıtların anketlerine ad verilebilir.");
  const label = text(formData, "label").slice(0, 60) || null;
  await db.edition.update({ where: { id: edition.id }, data: { label } });
  revalidatePath("/", "layout");
  return ok(label ? `Anket adı “${label}” olarak kaydedildi.` : "Anket adı temizlendi.");
}

// "Kimler görebilir" of a year, changed after it was opened.
export async function setEditionAccess(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const edition = await visibleEdition(text(formData, "id"));
  if (!edition) return fail("Kayıt bulunamadı.");
  const access = await readAccess(viewer, formData, edition.event.departmentId ?? null);
  await db.edition.update({ where: { id: edition.id }, data: access });
  revalidatePath("/admin", "layout"); // the lists, the menu and its year picker
  return ok(`${editionLabel(edition)}: görebilecekler kaydedildi.`);
}

// The year shown at the address of the event (and on the home page for CONFDSA).
export async function makeCurrentYear(_: ActionState, formData: FormData) {
  const edition = await visibleEdition(text(formData, "id"));
  if (!edition) return fail("Yıl bulunamadı.");
  await db.event.update({ where: { id: edition.eventId }, data: { currentYear: edition.year } });
  revalidatePath("/", "layout");
  return ok(`${edition.event.name} için güncel yıl artık ${edition.year}.`);
}

export async function updateEvent(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  const event = id.success ? await db.event.findUnique({ where: { id: id.data } }) : null;
  const years = event ? await db.edition.findMany({ where: { eventId: event.id } }) : [];
  if (!event || !canManageEvent(viewer, event, years)) return fail("Kayıt bulunamadı.");
  const parsed = z
    .object({ name: z.string().min(2, "Ad gerekli.").max(60), prefix: prefixSchema, order: z.coerce.number().int().min(0).max(999) })
    .safeParse({ name: text(formData, "name"), prefix: text(formData, "prefix").toUpperCase(), order: text(formData, "order") || "0" });
  if (!parsed.success) return fail(firstError(parsed.error));
  // Moving to another box: one the admin may use too.
  const boxId = text(formData, "departmentId") || event.departmentId;
  const box = boxId && objectId.safeParse(boxId).success ? await db.department.findUnique({ where: { id: boxId } }) : null;
  if (!box || (box.id !== event.departmentId && !canCreateIn(viewer, box))) return fail("Bir bölüm seçin.");
  await db.event.update({
    where: { id: event.id },
    data: {
      name: parsed.data.name,
      certificatePrefix: parsed.data.prefix,
      order: parsed.data.order,
      surveyOnly: formData.get("surveyOnly") === "on" || box.kind !== "EVENTS",
      departmentId: box.id,
    },
  });
  revalidatePath("/", "layout");
  return ok(box.kind === "COURSES" ? "Ders bilgileri kaydedildi." : "Etkinlik bilgileri kaydedildi.");
}

// An event with all its years, questions, sessions and responses. An event with responses needs
// its short name typed in, since its certificates stop verifying.
export async function deleteEvent(_: ActionState, formData: FormData) {
  const viewer = await requireAdmin();
  const id = objectId.safeParse(text(formData, "id"));
  const event = id.success ? await db.event.findUnique({ where: { id: id.data } }) : null;
  const years = event ? await db.edition.findMany({ where: { eventId: event.id } }) : [];
  if (!event || !canManageEvent(viewer, event, years)) return fail("Kayıt bulunamadı.");
  const course = await isCourse(event);
  if (!canDeleteEvent(viewer, event, years)) {
    return fail(
      course
        ? "Bu dersin göremediğiniz anketleri var; silmek için bir süper admine başvurun."
        : "Bu etkinliğin göremediğiniz yılları var; silmek için bir süper admine başvurun.",
    );
  }
  if (BUILT_IN_EVENTS.includes(event.slug)) return fail(`${event.name} sitenin kendi etkinliği; silinemez.`);
  const editionIds = (await db.edition.findMany({ where: { eventId: event.id }, select: { id: true } })).map((e) => e.id);
  const responses = await db.response.count({ where: { editionId: { in: editionIds } } });
  if (responses > 0 && text(formData, "confirmSlug") !== event.slug) {
    return fail(
      course
        ? `Bu dersin ${responses} yanıtı var. Silmek için kutuya kısa adını (${event.slug}) yazın.`
        : `Bu etkinliğin ${responses} yanıtı var. Silmek için kutuya kısa adını (${event.slug}) yazın.`,
    );
  }
  await db.$transaction([
    db.response.deleteMany({ where: { editionId: { in: editionIds } } }),
    db.question.deleteMany({ where: { editionId: { in: editionIds } } }),
    db.section.deleteMany({ where: { editionId: { in: editionIds } } }),
    db.surveySession.deleteMany({ where: { editionId: { in: editionIds } } }),
    db.edition.deleteMany({ where: { eventId: event.id } }),
    db.event.delete({ where: { id: event.id } }),
  ]);
  const jar = await cookies();
  const chosen = jar.get(ADMIN_EDITION_COOKIE)?.value;
  if (chosen && editionIds.includes(chosen)) jar.delete({ name: ADMIN_EDITION_COOKIE, path: "/admin" });
  revalidatePath("/", "layout");
  revalidatePath("/admin", "layout");
  return ok(course ? `${event.name} ve bütün anketleri silindi.` : `${event.name} ve bütün yılları silindi.`);
}

// Deletes a year or an individual survey together with its questions, sections, sessions and
// responses; only the sole remaining edition of the current year stays.
export async function deleteEdition(_: ActionState, formData: FormData) {
  const edition = await visibleEdition(text(formData, "id"));
  if (!edition) return fail("Kayıt bulunamadı.");
  const sameYearCount = await db.edition.count({ where: { eventId: edition.eventId, year: edition.year } });
  if (edition.year === edition.event.currentYear && sameYearCount <= 1) {
    return fail("Güncel yılın son kaydı silinemez; önce başka bir yılı güncel yapın.");
  }
  await db.$transaction([
    db.response.deleteMany({ where: { editionId: edition.id } }),
    db.question.deleteMany({ where: { editionId: edition.id } }),
    db.section.deleteMany({ where: { editionId: edition.id } }),
    db.surveySession.deleteMany({ where: { editionId: edition.id } }),
    db.edition.delete({ where: { id: edition.id } }),
  ]);
  const jar = await cookies();
  if (jar.get(ADMIN_EDITION_COOKIE)?.value === edition.id) jar.delete({ name: ADMIN_EDITION_COOKIE, path: "/admin" });
  revalidatePath("/", "layout");
  return ok(`${editionLabel(edition)} silindi.`);
}
