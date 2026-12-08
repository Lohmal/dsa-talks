import "server-only";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { copySeedFiles, updateSeedPaths } from "./seedUploads";
import { removeUnusedUploads } from "./uploads";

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
  await db.user.create({ data: { name: admin.name, email: admin.email, passwordHash, role: "SUPERADMIN" } }).catch((error) => {
    if (!isDuplicate(error)) throw error; // another instance created it first
  });
}

// The boxes every installation has: the site's events, and the sample surveys every admin may
// copy. Course surveys from before boxes belong to the DSA department.
export const BOXES = { events: "Etkinlikler", samples: "Örnek Anketler", legacyCourses: "Veri Bilimi ve Analitiği (DSA)" };

async function setUpBoxes() {
  // Admins from before roles saw everything and keep doing so. Every user created since has a
  // role (createUser, createFirstAdmin), so this only ever touches those.
  // Once, on the first start with roles: the admins from before become superadmins. Later a
  // user without a role stays an admin (roleOf), never a superadmin by accident.
  if (!(await db.user.count({ where: { role: "SUPERADMIN" } }))) {
    await db.user.updateMany({ where: { role: { isSet: false } }, data: { role: "SUPERADMIN" } });
  }

  const box = async (kind: "EVENTS" | "COURSES" | "SAMPLES", name: string) =>
    (await db.department.findFirst({ where: { kind, ...(kind === "COURSES" && { name }) } })) ??
    (await db.department.create({ data: { kind, name } }));
  const events = await box("EVENTS", BOXES.events);
  await box("SAMPLES", BOXES.samples);

  const loose = await db.event.findMany({ where: { OR: [{ departmentId: null }, { departmentId: { isSet: false } }] } });
  for (const event of loose) {
    const target = event.surveyOnly ? await box("COURSES", BOXES.legacyCourses) : events;
    await db.event.update({ where: { id: event.id }, data: { departmentId: target.id } });
  }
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
  // The files that came with the site are served from the uploads folder too; needs no database.
  const copied = await copySeedFiles();
  if (copied) console.log(`[bootstrap] ${copied} files copied from seed/ to the uploads folder`);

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
        return db.edition.findFirstOrThrow({ where: { eventId: event.id, year: FIRST_YEAR } });
      });
    if (isDsatalks) await adoptOrphans(edition.id);
    if ((await db.question.count({ where: { editionId: edition.id } })) === 0) await seedQuestions(edition.id);
  }

  await setUpBoxes();

  // Old /images/... and /files/... addresses saved in the years' content change to the new ones.
  const updated = await updateSeedPaths({
    editions: () => db.edition.findMany({ select: { id: true, content: true } }),
    updateEdition: async (id, content) => {
      await db.edition.update({ where: { id }, data: { content: content as Prisma.InputJsonValue } });
    },
  });
  if (updated) console.log(`[bootstrap] file addresses updated in ${updated} years`);

  // Photos and videos removed from every year (e.g. deleted from an album) leave the disk.
  const saved = await db.edition.findMany({ select: { content: true, certificateLogo: true } });
  const removed = await removeUnusedUploads(JSON.stringify(saved));
  if (removed.length) console.log(`[bootstrap] ${removed.length} unused uploads removed: ${removed.join(", ")}`);
}

let pending: Promise<void> | null = null;

export function ensureDefaults() {
  pending ??= run().catch((error) => {
    pending = null; // try again on the next call
    throw error;
  });
  return pending;
}
