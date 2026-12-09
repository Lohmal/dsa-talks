import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyPath, surveyTitle } from "@/lib/editions";

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/anket/[survey]">): Promise<Metadata> {
  const { event, survey } = await params;
  const edition = await findEdition(event, undefined, survey);
  return { title: edition ? surveyTitle(edition) : "Anket", robots: { index: false, follow: false } };
}

// /etkinlikler/<event>/anket/<survey>: an additional survey in the event's current year.
export default async function Page({ params }: PageProps<"/etkinlikler/[event]/anket/[survey]">) {
  const { event, survey } = await params;
  const edition = await findEdition(event, undefined, survey);
  if (!edition || edition.event.template !== "EVENT") notFound();
  // Course surveys moved to /anketler; printed QR codes keep working.
  if (edition.event.surveyOnly) permanentRedirect(surveyPath(edition) ?? "/");
  return <SurveyPage edition={edition} />;
}
