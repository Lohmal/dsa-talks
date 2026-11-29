import "server-only";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { moveAssetsToDisk } from "./moveAssets";
import { copySeedPhotos, updateSeedPaths } from "./seedUploads";

// First-run defaults and the move to events and years. Runs once per server process (see
// instrumentation.ts) and again lazily where it matters (login, pages), so a fresh database is
// always usable and an existing one is brought up to date before the first request.

export const DEFAULT_ADMIN = { name: "Admin", email: "admin@admin.com", password: "admin123" };

// The two series the site started with, and the survey details of their first year.
const EVENTS = [
  {
    event: { slug: "confdsa", name: "CONFDSA", template: "CONFERENCE" as const, certificatePrefix: "CONF", currentYear: 2026, order: 0 },
    survey: {
      eventName: "CONFDSA",
      speakersText: "",
      eventDateTr: "4–5 Kasım 2026",
      eventDateEn: "4–5 November 2026",
      venueTr: "Adana Alparslan Türkeş Bilim ve Teknoloji Üniversitesi, Adana",
      venueEn: "Adana Alparslan Türkeş Science and Technology University, Adana",
      certificateDate: "4–5 November 2026",
    },
  },
  {
    event: { slug: "dsatalks", name: "DSATalks", template: "EVENT" as const, certificatePrefix: "DSAT", currentYear: 2026, order: 1 },
    survey: {
      eventName: "DSATalks",
      speakersText: "Prof. Dr. İlker Ünal, Silvan Schwaller, Dr. Recep Erol",
      eventDateTr: "4–5 Kasım 2026",
      eventDateEn: "4–5 November 2026",
      venueTr: "ATÜ Kütüphane Konferans Salonu, Adana",
      venueEn: "ATÜ Library Conference Hall, Adana",
      certificateDate: "4–5 November 2026",
    },
  },
];
const FIRST_YEAR = 2026;

// The survey fields of the old single "Settings" document (before events and years).
const SURVEY_FIELDS = ["isOpen", "mode", "eventName", "speakersText", "eventDateTr", "eventDateEn", "venueTr", "venueEn", "certificateDate"];

// The questions of the printed "Etkinlik Memnuniyet Anketi" form.
type DefaultQuestion = {
  type: "RATING" | "TEXT" | "CHOICE";
  textTr: string;
  textEn: string;
  required: boolean;
  options?: { tr: string; en: string }[];
  allowOther?: boolean;
};

// Topics participants can pick for future events (multiple choice, plus "other").
export const TOPICS_QUESTION: DefaultQuestion = {
  type: "CHOICE",
  textTr: "İlerleyen etkinliklerde hangi konuların ele alınmasını istersiniz?",
  textEn: "Which topics would you like to see covered in future events?",
  required: false,
  allowOther: true,
  options: [
    ["Biyoinformatik için Veri Bilimi", "Data Science for Bioinformatics"],
    ["Adli Bilimler için Veri Bilimi", "Data Science for Forensics"],
    ["İstatistiksel Veri Analizi", "Statistical Data Analysis"],
    ["Veri Madenciliği", "Data Mining"],
    ["Büyük Veri Uygulamaları", "Big Data Applications"],
    ["Veri Ön İşleme ve Örnekleme", "Data Preprocessing and Sampling"],
    ["Olasılık ve İstatistik Kuramları", "Probabilistic and Statistical Theories"],
    ["Veri Görselleştirme ve Hikâye Anlatımı", "Data Visualization and Storytelling"],
    ["İş İnovasyonu için Veri Bilimi", "Data Science for Business Innovation"],
    ["Makine Öğrenmesi", "Machine Learning"],
    ["Derin Öğrenme", "Deep Learning"],
    ["Veri Gizliliği ve Güvenliği", "Data Privacy and Security"],
    ["Yapay Zekâ ve Etik", "AI and Ethics"],
  ].map(([tr, en]) => ({ tr, en })),
};

export const DEFAULT_QUESTIONS: DefaultQuestion[] = [
  ["Etkinliğin duyuru kanalları yeterlidir.", "The event's announcement channels were sufficient."],
  ["Etkinlik beklentilerimi karşılamaktadır.", "The event met my expectations."],
  ["Etkinlik içeriği anlaşılır ve öğreticidir.", "The event content was clear and instructive."],
  ["Etkinlik içeriği amaca uygundur.", "The event content suited its purpose."],
  ["Konuşmacı/Konuşmacılar konuya hakimdir.", "The speaker(s) had a good command of the subject."],
  [
    "Konuşmacının/Konuşmacıların katılımcılarla etkileşimi olumludur.",
    "The speaker(s) interacted well with the participants.",
  ],
  ["Katılımcı profili etkinliğin amacına uygundur.", "The participant profile suited the purpose of the event."],
  ["Fiziksel ortam uygundur.", "The physical environment was suitable."],
  ["Etkinlikten genel olarak memnunum.", "Overall, I am satisfied with the event."],
]
  .map(([textTr, textEn]): DefaultQuestion => ({ type: "RATING", textTr, textEn, required: true }))
  .concat(TOPICS_QUESTION, {
    type: "TEXT",
    textTr: "Etkinlikle ilgili diğer görüş ve önerileriniz",
    textEn: "Other comments and suggestions about the event",
    required: false,
  });

const isDuplicate = (error: unknown) => (error as { code?: string })?.code === "P2002";

// The first admin when the database has none: ADMIN_EMAIL / ADMIN_PASSWORD from .env if set,
// otherwise admin@admin.com / admin123. Works without e-mail; change the password in the panel.
export function firstAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  return email && password ? { name: "Admin", email, password } : DEFAULT_ADMIN;
}

async function createFirstAdmin() {
  const admin = firstAdmin();
  const passwordHash = await bcrypt.hash(admin.password, 10);
  await db.user.create({ data: { name: admin.name, email: admin.email, passwordHash } }).catch((error) => {
    if (!isDuplicate(error)) throw error; // another instance created it first
  });
}

async function legacySettings() {
  const result = (await db.$runCommandRaw({ find: "Settings", filter: { key: "main" }, limit: 1 })) as {
    cursor?: { firstBatch?: Record<string, unknown>[] };
  };
  const doc = result.cursor?.firstBatch?.[0];
  return doc ? Object.fromEntries(SURVEY_FIELDS.filter((key) => key in doc).map((key) => [key, doc[key]])) : {};
}

// Survey data saved before events and years (no editionId) belongs to DSATalks 2026.
async function adoptOrphans(editionId: string) {
  for (const collection of ["Response", "Question", "SurveySession"]) {
    await db.$runCommandRaw({
      update: collection,
      updates: [{ q: { editionId: { $exists: false } }, u: { $set: { editionId: { $oid: editionId } } }, multi: true }],
    });
  }
}

export async function seedQuestions(editionId: string) {
  await db.question.createMany({
    data: DEFAULT_QUESTIONS.map((q, order) => ({
      ...q,
      editionId,
      options: q.options ?? [],
      allowOther: q.allowOther ?? false,
      order,
    })),
  });
}

async function run() {
  // The photos that came with the site are served from the uploads folder too; needs no database.
  const copied = await copySeedPhotos();
  if (copied) console.log(`[bootstrap] ${copied} photos copied from seed/people to the uploads folder`);

  if ((await db.user.count()) === 0) await createFirstAdmin();

  for (const { event: data, survey } of EVENTS) {
    const event = await db.event.upsert({ where: { slug: data.slug }, update: {}, create: data }).catch(async (error) => {
      if (!isDuplicate(error)) throw error;
      return db.event.findUniqueOrThrow({ where: { slug: data.slug } });
    });
    if (await db.edition.count({ where: { eventId: event.id } })) continue;

    // First year of this series: DSATalks takes over the old settings and survey data.
    const isDsatalks = data.slug === "dsatalks";
    const edition = await db.edition
      .create({ data: { eventId: event.id, year: FIRST_YEAR, ...survey, ...(isDsatalks ? await legacySettings() : {}) } })
      .catch(async (error) => {
        if (!isDuplicate(error)) throw error;
        return db.edition.findUniqueOrThrow({ where: { eventId_year: { eventId: event.id, year: FIRST_YEAR } } });
      });
    if (isDsatalks) await adoptOrphans(edition.id);
    if ((await db.question.count({ where: { editionId: edition.id } })) === 0) await seedQuestions(edition.id);
  }

  // Files uploaded before uploads went to disk move there (once).
  const moved = await moveAssetsToDisk({
    assetIds: async () => (await db.asset.findMany({ select: { id: true } })).map((asset) => asset.id),
    asset: (id) => db.asset.findUnique({ where: { id }, select: { contentType: true, data: true } }),
    editions: () => db.edition.findMany({ select: { id: true, content: true, certificateLogo: true } }),
    updateEdition: async (id, data) => {
      await db.edition.update({ where: { id }, data: data as Prisma.EditionUpdateInput });
    },
    deleteAssets: async (ids) => {
      await db.asset.deleteMany({ where: { id: { in: ids } } });
    },
  });
  if (moved) console.log(`[bootstrap] ${moved} uploaded files moved from the database to the uploads folder`);

  // Old /images/people/... addresses saved in the years' content change to the new ones.
  const updated = await updateSeedPaths({
    editions: () => db.edition.findMany({ select: { id: true, content: true } }),
    updateEdition: async (id, content) => {
      await db.edition.update({ where: { id }, data: { content: content as Prisma.InputJsonValue } });
    },
  });
  if (updated) console.log(`[bootstrap] photo addresses updated in ${updated} years`);
}

let pending: Promise<void> | null = null;

export function ensureDefaults() {
  pending ??= run().catch((error) => {
    pending = null; // try again on the next call
    throw error;
  });
  return pending;
}
