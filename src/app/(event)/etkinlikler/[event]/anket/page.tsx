import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition } from "@/lib/editions";

export const metadata: Metadata = {
  title: "Etkinlik Memnuniyet Anketi – Event Satisfaction Survey",
  robots: { index: false, follow: false },
};

// /etkinlikler/<event>/anket: the survey of the event's current year (QR code on the admin panel).
export default async function Page({ params }: PageProps<"/etkinlikler/[event]/anket">) {
  const edition = await findEdition((await params).event);
  if (!edition || edition.event.template !== "EVENT") notFound();
  return <SurveyPage edition={edition} />;
}
