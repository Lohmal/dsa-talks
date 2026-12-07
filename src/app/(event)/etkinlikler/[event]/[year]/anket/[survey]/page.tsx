import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyTitle } from "@/lib/editions";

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
  return <SurveyPage edition={edition} />;
}
