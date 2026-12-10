"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, CalendarClock, Check, CheckCircle2, Download, Loader2, Lock, Mail, Send } from "lucide-react";
import PublicShell from "@/components/PublicShell";
import { useLanguage } from "@/i18n/LanguageProvider";
import { submitSurvey } from "@/app/(event)/anket/actions";
import { isQuestionVisible, type LiveAnswer } from "@/lib/conditions";
import { DEFAULT_SCALE, valuesOf } from "@/lib/scales";
import type { SubmitResult, SurveyProps, SurveyQuestion, SurveySection } from "./types";

type AnswerHandlers = {
  answers: Map<string, LiveAnswer>;
  invalid: Set<string>;
  childrenOf: Map<string, SurveyQuestion[]>;
  scaleOf: (question: SurveyQuestion) => SurveySection["scale"];
  isVisible: (id: string) => boolean;
  onRate: (id: string, rating: number) => void;
  onToggleChoice: (id: string, optionTr: string, single: boolean) => void;
  onOtherChange: (id: string, other: string) => void;
};

// The public "Etkinlik Memnuniyet Anketi": closed / waiting notices, the form, and the
// certificate once the answers are saved.
export default function SurveyView(props: SurveyProps) {
  const { m } = useLanguage();
  const [done, setDone] = useState<Extract<SubmitResult, { status: "success" }> | null>(null);

  return (
    <PublicShell title={m.survey.title} intro={m.survey.intro}>
      {done ? (
        <Success result={done} />
      ) : props.status === "open" ? (
        <SurveyForm {...props} onDone={setDone} />
      ) : (
        <Notice {...props} />
      )}
    </PublicShell>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl bg-white p-6 shadow-card ring-1 ring-ink/5 sm:p-10 ${className}`}>{children}</div>
  );
}

function Notice(props: Extract<SurveyProps, { status: "closed" | "waiting" | "sent" }>) {
  const { m, locale } = useLanguage();
  const closed = props.status === "closed";
  const Icon = props.status === "sent" ? CheckCircle2 : closed ? Lock : CalendarClock;
  const [title, text] =
    props.status === "sent"
      ? [m.survey.sentTitle, props.session ? m.survey.sentSessionText : m.survey.sentText]
      : closed
        ? [m.survey.closedTitle, m.survey.closedText]
        : [m.survey.waitingTitle, m.survey.waitingText];

  return (
    <Card className="text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-brand/10 text-brand">
        <Icon className="size-7" />
      </span>
      <h2 className="mt-6 text-2xl font-extrabold text-ink sm:text-3xl">{title}</h2>
      <p className="mx-auto mt-3 max-w-md text-muted">{text}</p>
      {props.status === "waiting" && props.next && (
        <div className="mx-auto mt-8 max-w-md rounded-2xl bg-surface p-5 text-left ring-1 ring-line">
          <p className="text-xs font-extrabold uppercase tracking-[0.28em] text-brand">{m.survey.next}</p>
          {props.next.talks.map((talk) => (
            <p key={talk.speaker + talk.title.tr} className="mt-2">
              <span className="block font-bold text-ink">{talk.title[locale]}</span>
              <span className="block text-sm text-muted">{talk.speaker}</span>
            </p>
          ))}
          <p className="mt-3 text-sm font-semibold text-ink">{props.next.dateTime[locale]}</p>
        </div>
      )}
    </Card>
  );
}

function SurveyForm({
  editionId,
  mode,
  sessionId,
  info,
  questions,
  sections,
  anonymous,
  fullyAnonymous,
  domains,
  onDone,
}: Extract<SurveyProps, { status: "open" }> & { onDone: (result: Extract<SubmitResult, { status: "success" }>) => void }) {
  const { m, locale } = useLanguage();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<Extract<SubmitResult, { status: "error" }> | null>(null);
  // The error came from "İleri" (this part is not complete), not from the server.
  const [stepError, setStepError] = useState(false);
  const [answers, setAnswers] = useState<Map<string, LiveAnswer>>(() => new Map());
  const [page, setPage] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const invalid = new Set(error?.fields ?? []);

  // Every part is a page; a survey without sections is one page, as before.
  const pages: SurveySection[] = sections.length
    ? sections
    : [{ id: null, title: null, description: null, scale: { hint: DEFAULT_SCALE.hint, points: DEFAULT_SCALE.points } }];
  const multi = pages.length > 1;
  const last = pages.length - 1;

  const { questionsById, childrenOf, topLevel, pageOf, scaleOf } = useMemo(() => {
    const byId = new Map(questions.map((q) => [q.id, q]));
    const kids = new Map<string, SurveyQuestion[]>();
    const top: SurveyQuestion[] = [];
    for (const q of questions) {
      if (q.showIf && byId.has(q.showIf.questionId)) {
        const list = kids.get(q.showIf.questionId) ?? [];
        list.push(q);
        kids.set(q.showIf.questionId, list);
      } else {
        top.push(q);
      }
    }
    const pageIndex = new Map(pages.map((p, i) => [p.id, i]));
    const scales = new Map(pages.map((p) => [p.id, p.scale]));
    // A follow-up is asked on the page of the question it hangs under.
    const rootOf = (q: SurveyQuestion, seen = new Set<string>()): SurveyQuestion => {
      const parent = q.showIf ? byId.get(q.showIf.questionId) : undefined;
      if (!parent || seen.has(q.id)) return q;
      seen.add(q.id);
      return rootOf(parent, seen);
    };
    return {
      questionsById: byId,
      childrenOf: kids,
      topLevel: top,
      pageOf: (id: string) => {
        const q = byId.get(id);
        return q ? (pageIndex.get(rootOf(q).sectionId) ?? 0) : 0;
      },
      // Sections without a page of their own (all their questions are follow-ups) use the default.
      scaleOf: (q: SurveyQuestion) => scales.get(q.sectionId) ?? { hint: DEFAULT_SCALE.hint, points: DEFAULT_SCALE.points },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pages follows sections
  }, [questions, sections]);

  const domainList = domains.map((domain) => `@${domain}`).join(", ");
  const emailHint = [anonymous ? m.survey.anonymous.emailHint : m.survey.emailHint, domains.length > 0 && m.survey.domainHint.replace("{domains}", domainList)]
    .filter(Boolean)
    .join(" ");

  const handlers: AnswerHandlers = {
    answers,
    invalid,
    childrenOf,
    scaleOf,
    isVisible: (id) => isQuestionVisible(id, questionsById, answers),
    onRate: (id, rating) =>
      setAnswers((prev) => {
        const next = new Map(prev);
        next.set(id, { ...next.get(id), rating });
        return next;
      }),
    onToggleChoice: (id, optionTr, single) =>
      setAnswers((prev) => {
        const next = new Map(prev);
        const current = next.get(id) ?? {};
        const picked = current.choices ?? [];
        const choices = single
          ? [optionTr]
          : picked.includes(optionTr)
            ? picked.filter((c) => c !== optionTr)
            : [...picked, optionTr];
        next.set(id, { ...current, choices });
        return next;
      }),
    onOtherChange: (id, other) =>
      setAnswers((prev) => {
        const next = new Map(prev);
        next.set(id, { ...next.get(id), other });
        return next;
      }),
  };

  // Rows switched off in Anket Ayarları, or left empty, are not shown.
  const rows: { label: string; value: React.ReactNode }[] = [
    ...(info.show.eventName ? [{ label: m.survey.info.eventName, value: info.eventName }] : []),
    ...(info.show.speaker ? [{ label: m.survey.info.speaker, value: info.speaker }] : []),
    ...(info.show.speaker && info.talks.length
      ? [
          {
            label: m.survey.info.talk,
            value:
              info.talks.length === 1 ? (
                info.talks[0].title[locale]
              ) : (
                <ul className="space-y-1.5">
                  {info.talks.map((talk) => (
                    <li key={talk.speaker + talk.title.tr}>
                      {talk.title[locale]} <span className="font-normal text-muted">· {talk.speaker}</span>
                    </li>
                  ))}
                </ul>
              ),
          },
        ]
      : []),
    ...(info.show.dateTime ? [{ label: m.survey.info.dateTime, value: info.dateTime[locale] }] : []),
    ...(info.show.venue ? [{ label: m.survey.info.venue, value: info.venue[locale] }] : []),
  ].filter((row) => row.value);

  // The required questions of a page left unanswered (and on the first page the name and e-mail),
  // checked the same way the server checks them.
  const missingOn = (index: number) => {
    const fields: string[] = [];
    const form = formRef.current;
    const value = (name: string) => String((form?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "").trim();
    if (index === 0) {
      if (!anonymous && value("name").length < 3) fields.push("name");
      if (!fullyAnonymous && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("email"))) fields.push("email");
    }
    for (const q of questions) {
      if (!q.required || pageOf(q.id) !== index || !handlers.isVisible(q.id)) continue;
      const answer = answers.get(q.id);
      const answered =
        q.type === "RATING"
          ? !!answer?.rating
          : q.type === "CHOICE"
            ? (answer?.choices?.length ?? 0) > 0 || !!answer?.other?.trim()
            : value(`q_${q.id}`).length > 0;
      if (!answered) fields.push(q.id);
    }
    return fields;
  };

  const showError = (result: Extract<SubmitResult, { status: "error" }>, fromStep: boolean) => {
    setError(result);
    setStepError(fromStep);
    requestAnimationFrame(() => errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const goTo = (index: number) => {
    setPage(index);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const next = () => {
    const fields = missingOn(page);
    if (fields.length) return showError({ status: "error", code: "invalid", fields }, true);
    setError(null);
    goTo(page + 1);
  };

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Enter on an earlier page moves on instead of sending.
    if (multi && page < last) return next();
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await submitSurvey(formData);
      if (result.status === "success") {
        onDone(result);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      // Back to the first page with something to fix.
      const pagesWithErrors = (result.fields ?? []).map((field) =>
        field === "name" || field === "email" ? 0 : field === "kvkk" ? last : pageOf(field),
      );
      if (pagesWithErrors.length) setPage(Math.min(...pagesWithErrors));
      showError(result, false);
    });
  };

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="scroll-mt-6 space-y-6">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="editionId" value={editionId} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="sessionId" value={sessionId ?? ""} />
      {/* Honeypot: hidden from people, filled in by bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />

      {multi && (
        <div className="space-y-2 rounded-2xl bg-white px-5 py-4 shadow-sm ring-1 ring-line" aria-live="polite">
          <p className="text-sm font-bold text-ink">
            {m.survey.stepProgress.replace("{n}", String(page + 1)).replace("{total}", String(pages.length))}
            {pages[page].title && <span className="font-semibold text-muted"> · {pages[page].title[locale]}</span>}
          </p>
          <div className="h-2 overflow-hidden rounded-full bg-surface ring-1 ring-line">
            <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${((page + 1) / pages.length) * 100}%` }} />
          </div>
        </div>
      )}

      {error && (
        <div
          ref={errorRef}
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-brand/[0.07] p-4 font-semibold text-brand-dark ring-1 ring-brand/20"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0" />
          {stepError ? m.survey.stepIncomplete : m.survey.errors[error.code].replace("{domains}", domainList)}
        </div>
      )}

      {/* Every page stays in the form (hidden when not shown), so all answers are sent together. */}
      {pages.map((section, index) => {
        const own = topLevel.filter((q) => (pageOf(q.id) === index));
        const ratings = own.filter((q) => q.type === "RATING");
        const others = own.filter((q) => q.type !== "RATING");
        const title = section.title?.[locale];
        const description = section.description?.[locale];
        return (
          <div key={section.id ?? "first"} hidden={multi && page !== index} className="space-y-6">
            {index === 0 && rows.length > 0 && (
              <Card className="p-0! overflow-hidden">
                <dl className="divide-y divide-line">
                  {rows.map(({ label, value }) => (
                    <div key={label} className="grid gap-1 px-6 py-4 sm:grid-cols-[13rem_1fr] sm:gap-6 sm:px-8">
                      <dt className="text-sm font-bold text-muted">{label}</dt>
                      <dd className="font-semibold text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            )}

            {index === 0 && fullyAnonymous && (
              <Card>
                <p className="text-sm text-muted">{m.survey.anonymous.fullNote}</p>
              </Card>
            )}

            {index === 0 && !fullyAnonymous && (
              <Card>
                <SectionTitle>{m.survey.you}</SectionTitle>
                {anonymous && <p className="mt-2 text-sm text-muted">{m.survey.anonymous.note}</p>}
                <div className={`mt-6 grid gap-5 ${anonymous ? "" : "sm:grid-cols-2"}`}>
                  {!anonymous && (
                    <Field
                      label={m.survey.name}
                      hint={invalid.has("name") ? m.survey.errors.name : m.survey.nameHint}
                      invalid={invalid.has("name")}
                    >
                      <input
                        name="name"
                        required
                        minLength={3}
                        maxLength={120}
                        autoComplete="name"
                        placeholder={m.survey.namePlaceholder}
                        className={inputClass(invalid.has("name"))}
                      />
                    </Field>
                  )}
                  <Field
                    label={m.survey.email}
                    hint={
                      invalid.has("email")
                        ? error?.code === "domain"
                          ? m.survey.errors.domain.replace("{domains}", domainList)
                          : m.survey.errors.email
                        : emailHint
                    }
                    invalid={invalid.has("email")}
                  >
                    <input
                      name="email"
                      type="email"
                      required
                      maxLength={200}
                      autoComplete="email"
                      inputMode="email"
                      placeholder={m.survey.emailPlaceholder}
                      className={inputClass(invalid.has("email"))}
                    />
                  </Field>
                </div>
              </Card>
            )}

            {ratings.length > 0 ? (
              <Card>
                <SectionTitle>{title ?? m.survey.evaluation}</SectionTitle>
                {description && <p className="mt-2 text-muted">{description}</p>}
                <p className="mt-2 text-sm text-muted">{section.scale.hint[locale]}</p>
                <ul className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-ink">
                  {valuesOf(section.scale.points.length).map((value) => (
                    <li key={value} className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 ring-1 ring-line">
                      <span className="grid size-5 place-items-center rounded-full bg-ink text-[0.7rem] font-black text-white">
                        {value}
                      </span>
                      {section.scale.points[value - 1]?.[locale]}
                    </li>
                  ))}
                </ul>

                <ol className="mt-8 divide-y divide-line border-y border-line">
                  {ratings.map((question, n) => (
                    <RatingRow key={question.id} index={n + 1} question={question} handlers={handlers} />
                  ))}
                </ol>
              </Card>
            ) : (
              title && (
                <div className="px-1">
                  <SectionTitle>{title}</SectionTitle>
                  {description && <p className="mt-2 text-muted">{description}</p>}
                </div>
              )
            )}

            {others.map((question) =>
              question.type === "CHOICE" ? (
                <ChoiceCard key={question.id} question={question} handlers={handlers} />
              ) : (
                <Card key={question.id}>
                  <label htmlFor={`q_${question.id}`} className="block">
                    <SectionTitle>{locale === "en" ? question.textEn : question.textTr}</SectionTitle>
                    {!question.required && <span className="mt-1 block text-sm text-muted">{m.survey.optional}</span>}
                  </label>
                  <textarea
                    id={`q_${question.id}`}
                    name={`q_${question.id}`}
                    rows={5}
                    maxLength={3000}
                    required={question.required}
                    placeholder={m.survey.commentPlaceholder}
                    className={`${inputClass(invalid.has(question.id))} mt-5 resize-y`}
                  />
                </Card>
              ),
            )}
          </div>
        );
      })}

      <div className="flex flex-col items-center gap-4 pt-2 text-center">
        {page === last && (
          <>
            <p className="max-w-lg text-sm text-muted">{m.survey.privacy}</p>
            <KvkkConsent invalid={invalid.has("kvkk")} />
          </>
        )}
        <div className="flex w-full flex-col-reverse items-center justify-center gap-3 sm:w-auto sm:flex-row">
          {multi && page > 0 && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                goTo(page - 1);
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-8 py-4 text-lg font-bold text-ink ring-1 ring-line transition hover:ring-ink/40 sm:w-auto"
            >
              <ArrowLeft className="size-5" />
              {m.survey.stepBack}
            </button>
          )}
          {page < last ? (
            <button
              type="button"
              onClick={next}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-8 py-4 text-lg font-bold text-white shadow-lg shadow-ink/20 transition hover:bg-navy sm:w-auto"
            >
              {m.survey.stepNext}
              <ArrowRight className="size-5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={pending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand px-8 py-4 text-lg font-bold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-70 sm:w-auto"
            >
              {pending ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
              {pending ? m.survey.submitting : m.survey.submit}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

function RatingButtons({
  question,
  invalid,
  value,
  onChange,
  scale,
  className = "",
}: {
  question: SurveyQuestion;
  invalid: boolean;
  value: number | null | undefined;
  onChange: (rating: number) => void;
  scale: SurveySection["scale"];
  className?: string;
}) {
  const { locale } = useLanguage();
  const points = scale.points.length;
  return (
    <div
      role="radiogroup"
      aria-labelledby={`label_${question.id}`}
      aria-required={question.required}
      aria-invalid={invalid}
      // One column per point on phones; a row of buttons on wider screens.
      style={{ gridTemplateColumns: `repeat(${points}, minmax(0, 1fr))` }}
      className={className}
    >
      {valuesOf(points).map((score) => {
        const name = scale.points[score - 1]?.[locale] ?? String(score);
        return (
          <label key={score} className="group relative cursor-pointer" title={name}>
            <input
              type="radio"
              name={`q_${question.id}`}
              value={score}
              required={question.required}
              checked={value === score}
              onChange={() => onChange(score)}
              className="peer sr-only"
              aria-label={`${score} – ${name}`}
            />
            <span
              className={`grid h-11 place-items-center rounded-xl text-base font-extrabold tabular-nums ring-1 transition md:w-11 ${
                invalid ? "ring-brand/50" : "ring-line"
              } bg-white text-ink group-hover:ring-ink/40 peer-checked:bg-ink peer-checked:text-white peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand`}
            >
              {score}
            </span>
          </label>
        );
      })}
    </div>
  );
}

function RatingRow({ index, question, handlers }: { index: number; question: SurveyQuestion; handlers: AnswerHandlers }) {
  const { locale } = useLanguage();
  const text = locale === "en" ? question.textEn : question.textTr;
  const invalid = handlers.invalid.has(question.id);
  const answer = handlers.answers.get(question.id);

  return (
    <li className={`py-5 transition-colors ${invalid ? "-mx-3 rounded-xl bg-brand/5 px-3" : ""}`}>
      <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-center md:gap-8">
        <p id={`label_${question.id}`} className="flex gap-3 font-semibold leading-snug text-ink">
          <span className={`w-6 shrink-0 font-black tabular-nums ${invalid ? "text-brand" : "text-brand/80"}`}>{index}</span>
          {text}
        </p>
        <RatingButtons
          question={question}
          invalid={invalid}
          value={answer?.rating}
          onChange={(score) => handlers.onRate(question.id, score)}
          scale={handlers.scaleOf(question)}
          className="grid gap-2 pl-9 md:flex md:pl-0"
        />
      </div>
      <FollowUps parentId={question.id} handlers={handlers} className="mt-4 sm:ml-9" />
    </li>
  );
}

function ChoiceInputs({ question, handlers }: { question: SurveyQuestion; handlers: AnswerHandlers }) {
  const { m, locale } = useLanguage();
  const name = `q_${question.id}`;
  const answer = handlers.answers.get(question.id);
  const picked = answer?.choices ?? [];

  return (
    <>
      <div
        role={question.singleChoice ? "radiogroup" : "group"}
        aria-label={locale === "en" ? question.textEn : question.textTr}
        className="mt-4 grid gap-2 sm:grid-cols-2"
      >
        {question.options.map((option, index) => {
          const checked = picked.includes(option.tr);
          return (
            <label key={option.tr} className="group relative cursor-pointer">
              <input
                type={question.singleChoice ? "radio" : "checkbox"}
                name={name}
                value={index}
                checked={checked}
                onChange={() => handlers.onToggleChoice(question.id, option.tr, question.singleChoice)}
                className="peer sr-only"
              />
              <span className="flex h-full items-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-ink ring-1 ring-line transition group-hover:ring-ink/40 peer-checked:bg-ink peer-checked:text-white peer-checked:ring-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand">
                <span
                  className={`grid size-5 shrink-0 place-items-center ring-1 ring-current/40 ${
                    question.singleChoice ? "rounded-full" : "rounded-md"
                  }`}
                >
                  {question.singleChoice ? (
                    <span className={`size-2 rounded-full bg-current transition-opacity ${checked ? "opacity-100" : "opacity-0"}`} />
                  ) : (
                    <Check className={`size-3.5 transition-opacity ${checked ? "opacity-100" : "opacity-0"}`} />
                  )}
                </span>
                {option[locale]}
              </span>
            </label>
          );
        })}
      </div>
      {question.allowOther && (
        <label className="mt-4 block">
          <span className="text-sm font-bold text-ink">{m.survey.otherLabel}</span>
          <input
            name={`${name}_other`}
            maxLength={300}
            value={answer?.other ?? ""}
            onChange={(e) => handlers.onOtherChange(question.id, e.target.value)}
            placeholder={m.survey.otherPlaceholder}
            className={`${inputClass(false)} mt-2`}
          />
        </label>
      )}
    </>
  );
}

function ChoiceCard({ question, handlers }: { question: SurveyQuestion; handlers: AnswerHandlers }) {
  const { m, locale } = useLanguage();
  const invalid = handlers.invalid.has(question.id);
  const hint = question.singleChoice ? m.survey.singleHint : m.survey.multiHint;

  return (
    <Card className={invalid ? "ring-2 ring-brand/40" : ""}>
      <SectionTitle>{locale === "en" ? question.textEn : question.textTr}</SectionTitle>
      <p className="mt-1 text-sm text-muted">
        {hint}
        {!question.required && ` · ${m.survey.optional}`}
      </p>
      <ChoiceInputs question={question} handlers={handlers} />
      <FollowUps parentId={question.id} handlers={handlers} className="mt-5" />
    </Card>
  );
}

// Conditional follow-up questions revealed directly beneath their parent question.
// Supports arbitrary nesting (a follow-up can itself trigger further follow-ups).
function FollowUps({
  parentId,
  handlers,
  className = "",
}: {
  parentId: string;
  handlers: AnswerHandlers;
  className?: string;
}) {
  const { m, locale } = useLanguage();
  const visibleKids = (handlers.childrenOf.get(parentId) ?? []).filter((q) => handlers.isVisible(q.id));
  if (!visibleKids.length) return null;

  return (
    <div className={`space-y-4 border-l-2 border-brand/35 pl-4 sm:pl-5 ${className}`}>
      {visibleKids.map((child) => {
        const invalid = handlers.invalid.has(child.id);
        const text = locale === "en" ? child.textEn : child.textTr;
        const answer = handlers.answers.get(child.id);

        return (
          <div
            key={child.id}
            className={`rounded-2xl bg-surface p-4 ring-1 sm:p-5 ${invalid ? "ring-2 ring-brand/50" : "ring-line"}`}
          >
            {child.type === "TEXT" ? (
              <>
                <label htmlFor={`q_${child.id}`} className="block">
                  <span className="block text-base font-bold text-ink">{text}</span>
                  {!child.required && <span className="mt-0.5 block text-xs text-muted">{m.survey.optional}</span>}
                </label>
                <textarea
                  id={`q_${child.id}`}
                  name={`q_${child.id}`}
                  rows={3}
                  maxLength={3000}
                  required={child.required}
                  placeholder={m.survey.commentPlaceholder}
                  className={`${inputClass(invalid)} mt-3 resize-y`}
                />
              </>
            ) : child.type === "CHOICE" ? (
              <>
                <p className="text-base font-bold text-ink">{text}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {child.singleChoice ? m.survey.singleHint : m.survey.multiHint}
                  {!child.required && ` · ${m.survey.optional}`}
                </p>
                <ChoiceInputs question={child} handlers={handlers} />
              </>
            ) : (
              <>
                <p id={`label_${child.id}`} className="text-base font-bold text-ink">
                  {text}
                </p>
                {!child.required && <p className="mt-0.5 text-xs text-muted">{m.survey.optional}</p>}
                <p className="mt-1 text-xs text-muted">{handlers.scaleOf(child).hint[locale]}</p>
                <RatingButtons
                  question={child}
                  invalid={invalid}
                  value={answer?.rating}
                  onChange={(score) => handlers.onRate(child.id, score)}
                  scale={handlers.scaleOf(child)}
                  className="mt-3 grid gap-2 md:flex"
                />
              </>
            )}
            <FollowUps parentId={child.id} handlers={handlers} className="mt-4" />
          </div>
        );
      })}
    </div>
  );
}

function Success({ result }: { result: Extract<SubmitResult, { status: "success" }> }) {
  const { m } = useLanguage();
  const base = `/api/certificate/${result.token}`;

  // Certificates are off for this year: only the thanks.
  if (!result.certificate) {
    return (
      <Card className="text-center">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-600">
          <CheckCircle2 className="size-8" />
        </span>
        <h2 className="mt-6 text-3xl font-extrabold text-ink">{m.survey.successTitle}</h2>
        <p className="mt-3 text-muted">{m.survey.successText}</p>
      </Card>
    );
  }

  return (
    <Card className="text-center">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-600">
        <CheckCircle2 className="size-8" />
      </span>
      <h2 className="mt-6 text-3xl font-extrabold text-ink">{m.survey.successTitle}</h2>
      <p className="mt-3 text-muted">{m.survey.successText}</p>
      <p className="mx-auto mt-4 inline-flex max-w-full items-center gap-2 rounded-2xl bg-surface px-4 py-2 text-sm font-semibold text-ink ring-1 ring-line">
        <Mail className="size-4 shrink-0" />
        <span className="min-w-0 wrap-break-word">{m.survey.emailSent.replace("{email}", result.email)}</span>
      </p>

      {/* eslint-disable-next-line @next/next/no-img-element -- generated on request, not a static asset */}
      <img
        src={`${base}?format=png`}
        alt={`${m.meta.name} certificate – ${result.name}`}
        width={2000}
        height={1414}
        className="mt-8 h-auto w-full rounded-xl shadow-card ring-1 ring-ink/10"
      />

      <a
        href={`${base}?download=1`}
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-brand px-8 py-4 text-lg font-bold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-dark"
      >
        <Download className="size-5" />
        {m.survey.download}
      </a>
      <p className="mt-4 text-sm text-muted">
        {m.survey.certificateNo} <span className="font-bold text-ink">{result.certificateNo}</span>
      </p>
    </Card>
  );
}

// Required tick confirming the KVKK information notice was read (not a consent to anything extra).
function KvkkConsent({ invalid }: { invalid: boolean }) {
  const { m } = useLanguage();
  const [before, after] = m.kvkk.ack.split("{link}");
  return (
    <div className="max-w-lg">
      <label
        className={`flex cursor-pointer items-start gap-3 rounded-xl px-4 py-3 text-left text-sm font-semibold text-ink ring-1 ${
          invalid ? "bg-brand/[0.05] ring-brand/40" : "bg-white ring-line"
        }`}
      >
        <input type="checkbox" name="kvkk" required className="mt-0.5 size-4 shrink-0 accent-brand" />
        <span>
          {before}
          <a href="/kvkk" target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2 hover:text-brand-dark">
            {m.kvkk.link}
          </a>
          {after}
        </span>
      </label>
      {invalid && <p className="mt-1.5 text-left text-xs font-semibold text-brand">{m.kvkk.ackError}</p>}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xl font-extrabold tracking-[-0.01em] text-ink sm:text-2xl">{children}</h2>;
}

function Field({
  label,
  hint,
  invalid,
  children,
}: {
  label: string;
  hint: string;
  invalid: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-bold text-ink">{label}</span>
      <span className="mt-2 block">{children}</span>
      <span className={`mt-1.5 block text-xs ${invalid ? "font-semibold text-brand" : "text-muted"}`}>{hint}</span>
    </label>
  );
}

function inputClass(invalid: boolean) {
  return `w-full rounded-xl bg-white px-4 py-3 text-ink ring-1 transition placeholder:text-muted/60 focus:outline-none focus:ring-2 ${
    invalid ? "ring-brand focus:ring-brand" : "ring-line focus:ring-ink"
  }`;
}
