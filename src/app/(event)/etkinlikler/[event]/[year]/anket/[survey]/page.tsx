import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyPath, surveyTitle } from "@/lib/editions";

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/[year]/anket/[survey]">): Promise<Metadata> {
  const { event, year, survey } = await params;
  const edition = /^\d{4}$/.test(year) ? await findEdition(event, Number(year), survey) : null;
  return { title: edition ? surveyTitle(edition) : "Anket", robots: { index: false, follow: false } };
}

// /etkinlikler/<event>/<year>/anket/<survey>: an additional survey in a specific year of the event.
export default async function Page({ params }: PageProps<"/etkinlikler/[event]/[year]/anket/[survey]">) {
  const { event, year, survey } = await params;
  const edition = /^\d{4}$/.test(year) ? await findEdition(event, Number(year), survey) : null;
  if (!edition || edition.event.template !== "EVENT") notFound();
  // Course surveys moved to /anketler; printed QR codes keep working.
  if (edition.event.surveyOnly) permanentRedirect(surveyPath(edition) ?? "/");
  return <SurveyPage edition={edition} />;
}
