import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition } from "@/lib/editions";

export const metadata: Metadata = {
  title: "Etkinlik Memnuniyet Anketi – Event Satisfaction Survey | CONFDSA",
  robots: { index: false, follow: false },
};

// /anket: the survey of the conference's current year. Every event has its own survey under
// its page (/etkinlikler/<event>/anket).
export default async function Page() {
  await connection(); // built on each request: the database is not reachable while the image is built
  const edition = await findEdition("confdsa");
  if (!edition) notFound();
  return <SurveyPage edition={edition} />;
}
