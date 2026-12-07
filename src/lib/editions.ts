import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import type { Edition, Event } from "@prisma/client";
import { db } from "./db";
import { ensureDefaults } from "./bootstrap";
import { withDefaults } from "./bilingual";
import { conferenceDefaults, type ConferenceContent } from "@/confdsa/content";
import { eventDefaults, type EventContent } from "@/content/event";

// Events (CONFDSA, DSATalks, …) and their years. Everything a year shows or collects (texts,
// survey, questions, responses, certificates) belongs to one Edition.

export type EditionWithEvent = Edition & { event: Event };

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
    db.edition.findMany({ orderBy: [{ year: "desc" }, { createdAt: "asc" }] }),
  ]);
  return events.map((event) => ({ ...event, editions: editions.filter((edition) => edition.eventId === event.id) }));
});

// The year the admin panel works on: chosen with the selector at the top of the panel (a
// cookie), otherwise the current DSATalks year, otherwise any year.
export const ADMIN_EDITION_COOKIE = "admin-edition";

export const adminEdition = cache(async (): Promise<EditionWithEvent> => {
  const chosen = (await cookies()).get(ADMIN_EDITION_COOKIE)?.value;
  const edition = (chosen && (await getEdition(chosen))) || (await findEdition("dsatalks"));
  if (edition) return edition;
  const any = await db.edition.findFirstOrThrow({ orderBy: { createdAt: "asc" } });
  return (await getEdition(any.id))!;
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
export function surveyPath(edition: EditionWithEvent): string | null {
  const current = edition.year === edition.event.currentYear;
  if (edition.event.template === "CONFERENCE") return current ? "/anket" : null;
  const base = current ? `/etkinlikler/${edition.event.slug}/anket` : `/etkinlikler/${edition.event.slug}/${edition.year}/anket`;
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
export function editionPath(edition: EditionWithEvent) {
  const current = edition.year === edition.event.currentYear;
  if (edition.event.template === "CONFERENCE") return current ? "/" : `/${edition.year}`;
  return current ? `/etkinlikler/${edition.event.slug}` : `/etkinlikler/${edition.event.slug}/${edition.year}`;
}

export const editionLabel = (edition: EditionWithEvent) =>
  edition.label ? `${edition.event.name} ${edition.year} · ${edition.label}` : `${edition.event.name} ${edition.year}`;

export const editionFileSlug = (edition: EditionWithEvent) =>
  [edition.event.name, edition.year, edition.surveySlug || edition.label]
    .filter(Boolean)
    .join("-")
    .replace(/[^\w.-]+/g, "-");
