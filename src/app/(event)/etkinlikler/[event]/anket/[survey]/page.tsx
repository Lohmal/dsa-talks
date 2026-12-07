import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyTitle } from "@/lib/editions";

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
  return <SurveyPage edition={edition} />;
}
