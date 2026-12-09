import { MAX_POINTS } from "./scales";

// Shared condition evaluation for conditional (branching) survey questions.
// Used on the client (live show/hide) and on the server (validation & answer storage).

export type QuestionConditionData = {
  questionId: string;
  ratings: number[];
  choices: string[];
  other: boolean;
};

export type ConditionalQuestion = {
  id: string;
  type: "RATING" | "TEXT" | "CHOICE";
  options: { tr: string; en: string }[];
  allowOther: boolean;
  showIf: QuestionConditionData | null;
};

export type LiveAnswer = {
  rating?: number | null;
  choices?: string[]; // TR texts of selected options
  other?: string;
};

type RawCondition = {
  questionId: string;
  ratings?: number[];
  choices?: string[];
  other?: boolean | null;
};

export function normalizeCondition(raw: RawCondition | null | undefined): QuestionConditionData | null {
  if (!raw?.questionId) return null;
  const ratings = [...new Set((raw.ratings ?? []).filter((n) => Number.isInteger(n) && n >= 1 && n <= MAX_POINTS))].sort((a, b) => b - a);
  const choices = [...new Set((raw.choices ?? []).map((c) => c.trim()).filter(Boolean))];
  const other = raw.other === true;
  if (!ratings.length && !choices.length && !other) return null;
  return { questionId: raw.questionId, ratings, choices, other };
}

// Whether a question should be shown (and validated/saved) given the current answers.
// A child whose parent is hidden is also hidden, and cycles safely evaluate to hidden.
export function isQuestionVisible(
  questionId: string,
  questionsById: Map<string, ConditionalQuestion>,
  answers: Map<string, LiveAnswer>,
  visiting = new Set<string>(),
): boolean {
  if (visiting.has(questionId)) return false;
  const question = questionsById.get(questionId);
  if (!question) return false;
  const condition = question.showIf;
  if (!condition) return true;

  const parent = questionsById.get(condition.questionId);
  if (!parent) return true;

  visiting.add(questionId);
  const parentVisible = isQuestionVisible(parent.id, questionsById, answers, visiting);
  visiting.delete(questionId);
  if (!parentVisible) return false;

  const answer = answers.get(parent.id);
  if (!answer) return false;

  if (parent.type === "RATING") {
    return answer.rating != null && condition.ratings.includes(answer.rating);
  }
  if (parent.type === "CHOICE") {
    const picked = answer.choices ?? [];
    const choiceHit = condition.choices.some((c) => picked.includes(c));
    const otherHit = condition.other && (answer.other ?? "").trim().length > 0;
    return choiceHit || otherHit;
  }
  return false;
}

type ParentShape = { type: "RATING" | "TEXT" | "CHOICE"; options: { tr: string }[]; allowOther: boolean };

// A condition after its parent question was edited, or null when it no longer holds as it was
// set: the parent became another type, or an option (or the "other" field) it waits for is
// gone. A renamed option (its old text gone, a new text at the same place) keeps the condition
// under its new text.
export function remapCondition(condition: QuestionConditionData, before: ParentShape, after: ParentShape): QuestionConditionData | null {
  if (after.type !== before.type || after.type === "TEXT") return null;
  if (after.type === "RATING") return condition.ratings.length ? condition : null;
  const oldTexts = new Set(before.options.map((o) => o.tr));
  const newTexts = new Set(after.options.map((o) => o.tr));
  const choices = condition.choices.map((choice) => {
    if (newTexts.has(choice)) return choice;
    const renamed = after.options[before.options.findIndex((o) => o.tr === choice)]?.tr;
    return renamed && !oldTexts.has(renamed) ? renamed : null;
  });
  if (choices.includes(null) || (condition.other && !after.allowOther)) return null;
  return { ...condition, choices: [...new Set(choices as string[])] };
}

// True if pointing `questionId` to `parentId` would form a cycle (including self-reference).
export function wouldCreateCycle(
  questionId: string | undefined,
  parentId: string,
  questionsById: Map<string, { id: string; showIf?: { questionId: string } | null }>,
): boolean {
  if (!questionId) return false;
  let cursor: string | undefined = parentId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === questionId) return true;
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = questionsById.get(cursor)?.showIf?.questionId;
  }
  return false;
}

// All transitive child question IDs of `questionId` (used to disable invalid parents in the UI).
export function descendantIds(
  questionId: string,
  questions: { id: string; showIf?: { questionId: string } | null }[],
): Set<string> {
  const result = new Set<string>();
  const queue = [questionId];
  while (queue.length) {
    const current = queue.shift()!;
    for (const q of questions) {
      if (q.showIf?.questionId === current && !result.has(q.id)) {
        result.add(q.id);
        queue.push(q.id);
      }
    }
  }
  return result;
}

// Human-readable Turkish summary for the admin question list.
export function conditionSummary(
  condition: QuestionConditionData,
  parent: { type: "RATING" | "TEXT" | "CHOICE" },
  parentNumber: number,
): string {
  if (parent.type === "RATING") {
    const list = condition.ratings.join(", ");
    return `${parentNumber}. soruda ${list} puan seçilirse`;
  }
  const parts = [
    ...condition.choices.map((c) => `“${c}”`),
    ...(condition.other ? ["“Diğer” alanı doldurulursa"] : []),
  ];
  if (condition.choices.length && condition.other) {
    return `${parentNumber}. soruda ${condition.choices.map((c) => `“${c}”`).join(", ")} seçilirse veya “Diğer” doldurulursa`;
  }
  if (condition.other) return `${parentNumber}. soruda “Diğer” alanı doldurulursa`;
  return `${parentNumber}. soruda ${parts.join(", ")} seçilirse`;
}
