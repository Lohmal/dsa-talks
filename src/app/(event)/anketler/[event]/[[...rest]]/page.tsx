import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import SurveyPage from "@/components/survey/SurveyPage";
import { findEdition, surveyPath, surveyTitle } from "@/lib/editions";

// /anketler/<course>[/<year>][/<survey>]: a survey-only event (a course). The year is given only
// for an earlier year; <survey> picks one of several surveys of that year (Dönem Sonu, AKTS, …).
async function load(params: PageProps<"/anketler/[event]/[[...rest]]">["params"]) {
  const { event, rest = [] } = await params;
  const [first, second] = rest;
  if (rest.length > 2) return null;
  const year = first && /^\d{4}$/.test(first) ? Number(first) : undefined;
  const survey = year ? second : rest.length === 1 ? first : undefined;
  if (!year && rest.length === 2) return null;
  return findEdition(event, year, survey);
}

export async function generateMetadata({ params }: PageProps<"/anketler/[event]/[[...rest]]">): Promise<Metadata> {
  const edition = await load(params);
  return { title: edition ? surveyTitle(edition) : "Anket", robots: { index: false, follow: false } };
}

export default async function Page({ params }: PageProps<"/anketler/[event]/[[...rest]]">) {
  const edition = await load(params);
  if (!edition || edition.event.template !== "EVENT") notFound();
  // An event with a public page keeps its survey under /etkinlikler.
  if (!edition.event.surveyOnly) permanentRedirect(surveyPath(edition) ?? "/");
  return <SurveyPage edition={edition} />;
}
