import "server-only";
import type { Prisma, Question, Response } from "@prisma/client";
import { db } from "./db";
import { responseTalks, speakerNames, talkTitles } from "./talks";
import { DEFAULT_SCALE, toFive, type Scale } from "./scales";

// Which responses of a year an admin page, chart or Excel export looks at:
// "all", "event" (EVENT mode) or a speaker window id.
export type Scope = string;

export function scopeWhere(editionId: string, scope: Scope | undefined): Prisma.ResponseWhereInput {
  if (!scope || scope === "all") return { editionId };
  if (scope === "event") return { editionId, scope: "event" };
  return /^[a-f0-9]{24}$/.test(scope) ? { editionId, sessionId: scope } : { id: "000000000000000000000000" };
}

export async function scopeOptions(editionId: string) {
  const [sessions, eventCount] = await Promise.all([
    db.surveySession.findMany({ where: { editionId }, orderBy: { startsAt: "asc" } }),
    db.response.count({ where: { editionId, scope: "event" } }),
  ]);
  return { sessions, eventCount };
}

// points: how many points its scale has; labels: their Turkish names from 1 up (numbers only for
// a deleted question answered on another scale); distribution[i]: how many gave i + 1.
export type QuestionStat = {
  questionId: string;
  text: string;
  average: number | null;
  count: number;
  points: number;
  labels: string[];
  distribution: number[];
};

// Averages and counts per rating question, on each question's own scale. Questions that were
// deleted after people answered them still appear (with the text they had), after the current ones.
export function ratingStats(
  responses: Pick<Response, "answers">[],
  questions: Question[],
  scales: Map<string, Scale> = new Map(),
): QuestionStat[] {
  const stats = new Map<string, QuestionStat & { sum: number }>();
  const ensure = (questionId: string, text: string, points: number) => {
    let stat = stats.get(questionId);
    if (!stat) {
      const scale = scales.get(questionId) ?? DEFAULT_SCALE;
      const labels = scale.points.length === points ? scale.points.map((p) => p.tr) : Array.from({ length: points }, (_, i) => String(i + 1));
      stat = { questionId, text, average: null, count: 0, sum: 0, points, labels, distribution: Array(points).fill(0) };
      stats.set(questionId, stat);
    }
    return stat;
  };

  for (const question of questions) {
    if (question.type === "RATING") ensure(question.id, question.textTr, (scales.get(question.id) ?? DEFAULT_SCALE).points.length);
  }
  for (const response of responses) {
    for (const answer of response.answers) {
      if (answer.type !== "RATING" || !answer.rating) continue;
      const stat = ensure(answer.questionId, answer.textTr, answer.scale ?? 5);
      // An answer given before its scale was changed to fewer points is left out of the counts.
      if (answer.rating > stat.points) continue;
      stat.count += 1;
      stat.sum += answer.rating;
      stat.distribution[answer.rating - 1] += 1;
    }
  }

  return [...stats.values()]
    .filter((stat) => stat.count > 0 || questions.some((q) => q.id === stat.questionId))
    .map(({ sum, ...stat }) => ({ ...stat, average: stat.count ? sum / stat.count : null }));
}

// Mean of all ratings in one response, for lists; answers on other scales are put on 1…5 first.
export function responseAverage(response: Pick<Response, "answers">) {
  const ratings = response.answers
    .filter((answer) => answer.rating)
    .map((answer) => toFive(answer.rating as number, answer.scale ?? 5));
  return ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
}

// The mean of every rating of these questions, on 1…5.
export function overallAverage(stats: QuestionStat[]) {
  let sum = 0;
  let count = 0;
  for (const stat of stats) {
    if (stat.average === null) continue;
    sum += toFive(stat.average, stat.points) * stat.count;
    count += stat.count;
  }
  return count ? sum / count : null;
}

export function scopeLabel(response: Pick<Response, "scope" | "talks" | "speaker" | "talkTitleTr" | "talkTitleEn">) {
  if (response.scope === "event") return "Tüm etkinlik";
  const talks = responseTalks(response);
  return talks.length ? `${speakerNames(talks)} – ${talkTitles(talks, "tr")}` : "Konuşmacı oturumu";
}

export type ChoiceStat = {
  questionId: string;
  text: string;
  singleChoice: boolean;
  respondents: number; // people who answered the question at all
  options: { label: string; count: number }[]; // most picked first
  others: string[]; // free-text "other" answers
};

// How often each option of a multiple-choice question was ticked.
export function choiceStats(responses: Pick<Response, "answers">[], questions: Question[]): ChoiceStat[] {
  const stats = new Map<string, ChoiceStat & { counts: Map<string, number> }>();
  const ensure = (questionId: string, text: string, singleChoice = false) => {
    let stat = stats.get(questionId);
    if (!stat) {
      stat = { questionId, text, singleChoice, respondents: 0, options: [], others: [], counts: new Map() };
      stats.set(questionId, stat);
    }
    return stat;
  };
  for (const q of questions) {
    if (q.type !== "CHOICE") continue;
    const stat = ensure(q.id, q.textTr, q.singleChoice === true);
    for (const option of q.options) stat.counts.set(option.tr, 0);
  }
  for (const response of responses) {
    for (const answer of response.answers) {
      if (answer.type !== "CHOICE") continue;
      const stat = ensure(answer.questionId, answer.textTr);
      if (answer.choices.length || answer.text) stat.respondents += 1;
      for (const choice of answer.choices) stat.counts.set(choice.tr, (stat.counts.get(choice.tr) ?? 0) + 1);
      if (answer.text) stat.others.push(answer.text);
    }
  }
  return [...stats.values()].map(({ counts, ...stat }) => ({
    ...stat,
    options: [...counts.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
  }));
}

// How many responses arrived in the last `hours` hours.
export function countSince(responses: Pick<Response, "createdAt">[], hours: number) {
  const since = Date.now() - hours * 60 * 60 * 1000;
  return responses.filter((response) => response.createdAt.getTime() > since).length;
}
