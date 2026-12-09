import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyPath, surveyTitle } from "@/lib/editions";

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/[year]/anket">): Promise<Metadata> {
  const p = await params;
  const edition = /^\d{4}$/.test(p.year) ? await findEdition(p.event, Number(p.year)) : null;
  return { title: edition ? surveyTitle(edition) : "Anket", robots: { index: false, follow: false } };
}

// /etkinlikler/<event>/<year>/anket: the survey of one event year (QR code on the admin panel).
export default async function Page({ params }: PageProps<"/etkinlikler/[event]/[year]/anket">) {
  const { event, year } = await params;
  const edition = /^\d{4}$/.test(year) ? await findEdition(event, Number(year)) : null;
  if (!edition || edition.event.template !== "EVENT") notFound();
  // Course surveys moved to /anketler; printed QR codes keep working.
  if (edition.event.surveyOnly) permanentRedirect(surveyPath(edition) ?? "/");
  return <SurveyPage edition={edition} />;
}
