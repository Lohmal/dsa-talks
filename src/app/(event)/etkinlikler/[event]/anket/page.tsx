import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyPath, surveyTitle } from "@/lib/editions";

export async function generateMetadata({ params }: PageProps<"/etkinlikler/[event]/anket">): Promise<Metadata> {
  const p = await params;
  const edition = await findEdition(p.event);
  return { title: edition ? surveyTitle(edition) : "Anket", robots: { index: false, follow: false } };
}

// /etkinlikler/<event>/anket: the survey of the event's current year (QR code on the admin panel).
export default async function Page({ params }: PageProps<"/etkinlikler/[event]/anket">) {
  const edition = await findEdition((await params).event);
  if (!edition || edition.event.template !== "EVENT") notFound();
  // Course surveys moved to /anketler; printed QR codes keep working.
  if (edition.event.surveyOnly) permanentRedirect(surveyPath(edition) ?? "/");
  return <SurveyPage edition={edition} />;
}
