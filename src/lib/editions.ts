import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Edition, Event } from "@prisma/client";
import { db } from "./db";
import { ensureDefaults } from "./bootstrap";
import { requireAdmin } from "./admin";
import { canSee, inBox, isSuper, onList, shownTo } from "./access";
import { withDefaults } from "./bilingual";
import { conferenceDefaults, type ConferenceContent } from "@/confdsa/content";
import { eventDefaults, type EventContent } from "@/content/event";

// Events (CONFDSA, DSATalks, …) and their years. Everything a year shows or collects (texts,
// survey, questions, responses, certificates) belongs to one Edition.

export type EditionWithEvent = Edition & { event: Event };
// What the lists of years carry: everything but the content (listEvents).
export type EditionListItem = Omit<Edition, "content"> & { event: Event };

const isObjectId = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);

export const getEdition = cache(async (id: string): Promise<EditionWithEvent | null> => {
  if (!isObjectId(id)) return null;
  const edition = await db.edition.findUnique({ where: { id } });
  const event = edition && (await db.event.findUnique({ where: { id: edition.eventId } }));
  return edition && event ? { ...edition, event } : null;
});

// A year (and optional named survey) of the event with this address; without a year, the year
// shown at its address. Without a surveySlug, returns the primary edition of that year.
export const findEdition = cache(
  async (slug: string, year?: number, surveySlug?: string | null): Promise<EditionWithEvent | null> => {
    await ensureDefaults();
    const event = await db.event.findUnique({ where: { slug } });
    if (!event) return null;
    const targetYear = year ?? event.currentYear;
    const edition = surveySlug
      ? await db.edition.findFirst({ where: { eventId: event.id, year: targetYear, surveySlug } })
      : (await db.edition.findFirst({
          where: { eventId: event.id, year: targetYear, OR: [{ surveySlug: null }, { surveySlug: { isSet: false } }] },
        })) ??
        (await db.edition.findFirst({ where: { eventId: event.id, year: targetYear }, orderBy: { createdAt: "asc" } }));
    return edition ? { ...edition, event } : null;
  },
);

// Every event with its years (newest first, surveys of the same year in creation order).
export const listEvents = cache(async () => {
  await ensureDefaults();
  const [events, editions] = await Promise.all([
    db.event.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }] }),
    // Without the content (up to megabytes a year): lists need names and years only.
    db.edition.findMany({ orderBy: [{ year: "desc" }, { createdAt: "asc" }], omit: { content: true } }),
  ]);
  return events.map((event) => ({ ...event, editions: editions.filter((edition) => edition.eventId === event.id) }));
});

// The boxes (departments) in their order of creation.
export const listDepartments = cache(() => db.department.findMany({ orderBy: { createdAt: "asc" } }));

// A course survey: survey-only and kept in a course box. A survey-only event in the events box is
// still an event (its speaker, date and venue texts stay, and it says "etkinlik"); the samples box
// holds both kinds, so its surveys get neither the course nor the event words.
export async function isCourse(event: { surveyOnly?: boolean | null; departmentId?: string | null }) {
  if (!event.surveyOnly) return false;
  const box = (await listDepartments()).find((department) => department.id === event.departmentId);
  return box?.kind === "COURSES";
}

// The events the signed-in admin sees, each with only the years they see (src/lib/access.ts);
// events left without a year are left out. Superadmins see everything in the boxes they chose
// to see (shownTo).
export const visibleEvents = cache(async () => {
  const viewer = await requireAdmin();
  const events = await listEvents();
  if (isSuper(viewer)) return events.filter((event) => shownTo(viewer, event));
  return events
    .filter((event) => inBox(viewer, event))
    .map((event) => ({ ...event, editions: event.editions.filter((edition) => onList(viewer, edition)) }))
    .filter((event) => event.editions.length > 0);
});

// A year by id, only if the signed-in admin sees it: every action that takes an id checks this.
export async function visibleEdition(id: string) {
  const viewer = await requireAdmin();
  const edition = await getEdition(id);
  return edition && canSee(viewer, edition.event, edition) ? edition : null;
}

// The year the admin panel works on: chosen with the selector at the top of the panel (a
// cookie) if the admin sees it, otherwise the first year they see (for superadmins the current
// DSATalks year). An admin who sees no year yet goes to the start page to open one.
export const ADMIN_EDITION_COOKIE = "admin-edition";

export const adminEdition = cache(async (): Promise<EditionWithEvent> => {
  const viewer = await requireAdmin();
  const chosen = (await cookies()).get(ADMIN_EDITION_COOKIE)?.value;
  const edition = chosen ? await visibleEdition(chosen) : null;
  if (edition) return edition;
  if (isSuper(viewer)) {
    const dsatalks = await findEdition("dsatalks");
    if (dsatalks) return dsatalks;
  }
  const first = (await visibleEvents()).find((event) => event.editions.length > 0);
  if (!first) redirect("/admin/baslangic");
  const pick = first.editions.find((e) => e.year === first.currentYear) ?? first.editions[0];
  return (await getEdition(pick.id))!;
});

// The content of a year: what was saved in the panel over the defaults of its template.
export function conferenceContent(edition: Edition): ConferenceContent {
  return withDefaults(conferenceDefaults(), edition.content);
}

export function eventContent(edition: Edition): EventContent {
  return withDefaults(eventDefaults(), edition.content);
}

// Where a year's survey is filled in: /anket for the conference, /etkinlikler/<event>/anket for an
// event (with the year for its earlier years), plus /<surveySlug> for additional surveys in the
// same year. Earlier conference years have no survey address (null).
export function surveyPath(edition: EditionListItem): string | null {
  const current = edition.year === edition.event.currentYear;
  if (edition.event.template === "CONFERENCE") return current ? "/anket" : null;
  // A course (survey-only event) has no public page; its surveys live under /anketler.
  const base = edition.event.surveyOnly
    ? `/anketler/${edition.event.slug}${current ? "" : `/${edition.year}`}`
    : current
      ? `/etkinlikler/${edition.event.slug}/anket`
      : `/etkinlikler/${edition.event.slug}/${edition.year}/anket`;
  return edition.surveySlug ? `${base}/${edition.surveySlug}` : base;
}

// The browser tab title of an event survey, from its own (upper-case) title in both languages.
export function surveyTitle(edition: EditionWithEvent) {
  const survey = (eventContent(edition).messages as { survey: { title: { tr: string; en: string } } }).survey.title;
  const words = (text: string, locale: string) =>
    text
      .toLocaleLowerCase(locale)
      .split(" ")
      .map((word) => word.charAt(0).toLocaleUpperCase(locale) + word.slice(1))
      .join(" ");
  const owner = edition.label ? `${edition.event.name} · ${edition.label}` : edition.event.name;
  return `${words(survey.tr, "tr")} – ${words(survey.en, "en")} | ${owner}`;
}

// A short fingerprint of a year's saved content. The content editor sends back the one it was
// opened with, so a save that would overwrite changes made meanwhile (another tab, another
// admin) is refused instead.
export const contentVersion = (content: unknown) =>
  createHash("sha1").update(JSON.stringify(content ?? null)).digest("hex");

// Whether answering this year's survey gives a certificate (on unless switched off; never when
// the survey is anonymous).
export const certificatesOn = (edition: { certificates: boolean | null; anonymous: boolean | null }) =>
  edition.certificates !== false && edition.anonymous !== true;

// The accepted e-mail domains of a year's survey ("ogr.atu.edu.tr, @atu.edu.tr" → two domains);
// empty: every address.
export const emailDomains = (edition: { emailDomains: string | null }) =>
  (edition.emailDomains ?? "")
    .split(/[\s,;]+/)
    .map((domain) => domain.trim().replace(/^@/, "").toLowerCase())
    .filter(Boolean);

// A response that has (or can get) a certificate: not one held back, not an anonymous one.
export const certificateIssuable = (emailStatus: string) => emailStatus !== "held" && emailStatus !== "anonymous";

// The public page of a year.
export function editionPath(edition: EditionListItem) {
  const current = edition.year === edition.event.currentYear;
  if (edition.event.template === "CONFERENCE") return current ? "/" : `/${edition.year}`;
  return current ? `/etkinlikler/${edition.event.slug}` : `/etkinlikler/${edition.event.slug}/${edition.year}`;
}

export const editionLabel = (edition: EditionListItem) =>
  edition.label ? `${edition.event.name} ${edition.year} · ${edition.label}` : `${edition.event.name} ${edition.year}`;

export const editionFileSlug = (edition: EditionWithEvent) =>
  [edition.event.name, edition.year, edition.surveySlug || edition.label]
    .filter(Boolean)
    .join("-")
    .replace(/[^\w.-]+/g, "-");
