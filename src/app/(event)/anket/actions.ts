"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getQuestionScales, getQuestions, GRACE_MS, tidyName } from "@/lib/survey";
import { getEdition } from "@/lib/editions";
import { formatDate } from "@/lib/time";
import { newCertificateNo, newCertificateToken } from "@/lib/certificates";
import { queueCertificateMail } from "@/lib/mailQueue";
import { certificatesOn, emailDomains } from "@/lib/editions";
import { createHmac } from "node:crypto";
import { claimDeviceKey, scopeOf } from "@/lib/device";
import { sessionTalks } from "@/lib/talks";
import { isQuestionVisible, normalizeCondition, type ConditionalQuestion, type LiveAnswer } from "@/lib/conditions";
import type { SubmitResult } from "@/components/survey/types";

const details = z.object({
  name: z.string().trim().min(3).max(120),
  email: z.email().max(200),
});

// An anonymous survey keeps only this fingerprint of the e-mail: enough to refuse a second answer
// from the same address in this year, impossible to turn back into the address.
const fingerprint = (editionId: string, email: string) =>
  `anon:${createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${editionId}:${email}`).digest("hex")}`;

const isUniqueError = (error: unknown, field: string) => {
  const e = error as { code?: string; meta?: { target?: unknown } };
  return e?.code === "P2002" && String(e.meta?.target ?? "").includes(field);
};

export async function submitSurvey(formData: FormData): Promise<SubmitResult> {
  // Bots fill every field, people never see this one.
  if (formData.get("website")) return { status: "error", code: "server" };

  const locale = formData.get("locale") === "en" ? "en" : "tr";
  const now = new Date();

  try {
    // 1. Is the survey of this year still open for what this visitor was shown?
    const settings = await getEdition(String(formData.get("editionId") ?? ""));
    const sessionId = String(formData.get("sessionId") ?? "") || null;
    if (!settings?.isOpen) return { status: "error", code: "closed" };

    let session = null;
    if (settings.mode === "SESSION") {
      session = sessionId && /^[a-f0-9]{24}$/.test(sessionId)
        ? await db.surveySession.findFirst({ where: { id: sessionId, editionId: settings.id } })
        : null;
      const inWindow =
        session && session.startsAt <= now && now.getTime() < session.endsAt.getTime() + GRACE_MS;
      if (!inWindow) return { status: "error", code: "closed" };
    }

    // 2. Validate the participant and the answers.
    const fields: string[] = [];
    // An anonymous survey asks no name; a fully anonymous one no e-mail either (one answer per device).
    const full = settings.fullyAnonymous === true;
    const anonymous = full || settings.anonymous === true;
    const parsed = details.safeParse({
      name: anonymous ? "Anonim" : formData.get("name"),
      email: full ? "device@anonim.invalid" : String(formData.get("email") ?? "").trim().toLowerCase(),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) fields.push(String(issue.path[0]));
    }

    const [questions, scales] = await Promise.all([getQuestions(settings.id), getQuestionScales(settings.id)]);

    // First read all submitted values so conditional visibility can be evaluated consistently
    // against parent answers (including chained conditions).
    const parsedAnswers = questions.map((question) => {
      const raw = formData.get(`q_${question.id}`);
      const base = { questionId: question.id, type: question.type, textTr: question.textTr, textEn: question.textEn };
      if (question.type === "RATING") {
        // On the scale of the question's section; the answer keeps its size.
        const points = scales.get(question.id)?.points.length ?? 5;
        const rating = Number(raw);
        const valid = Number.isInteger(rating) && rating >= 1 && rating <= points;
        return {
          question,
          valid,
          live: { rating: valid ? rating : null } as LiveAnswer,
          answer: { ...base, rating: valid ? rating : null, text: null, choices: [], scale: points },
        };
      }
      if (question.type === "CHOICE") {
        // Ticked options arrive as their index; the answer keeps the option texts themselves.
        const indices = [...new Set(formData.getAll(`q_${question.id}`).map(Number))].filter(
          (i) => Number.isInteger(i) && question.options[i],
        );
        const picked = question.singleChoice ? indices.slice(0, 1) : indices;
        const choices = picked.map((i) => ({ tr: question.options[i].tr, en: question.options[i].en }));
        const other = question.allowOther
          ? String(formData.get(`q_${question.id}_other`) ?? "").trim().slice(0, 300)
          : "";
        return {
          question,
          valid: choices.length > 0 || other.length > 0,
          live: { choices: choices.map((c) => c.tr), other } as LiveAnswer,
          answer: { ...base, rating: null, text: other || null, choices },
        };
      }
      const text = String(raw ?? "").trim().slice(0, 3000);
      return {
        question,
        valid: text.length > 0,
        live: {} as LiveAnswer,
        answer: { ...base, rating: null, text: text || null, choices: [] },
      };
    });

    const questionsById = new Map<string, ConditionalQuestion>(
      questions.map((q) => [
        q.id,
        { id: q.id, type: q.type, options: q.options, allowOther: q.allowOther, showIf: normalizeCondition(q.showIf) },
      ]),
    );
    const liveAnswers = new Map<string, LiveAnswer>(parsedAnswers.map((entry) => [entry.question.id, entry.live]));

    // Only visible questions are validated and stored; hidden follow-ups are skipped cleanly.
    const answers = [];
    for (const entry of parsedAnswers) {
      if (!isQuestionVisible(entry.question.id, questionsById, liveAnswers)) continue;
      if (!entry.valid && entry.question.required) fields.push(entry.question.id);
      answers.push(entry.answer);
    }

    // The KVKK information notice must have been acknowledged.
    if (formData.get("kvkk") !== "on") fields.push("kvkk");

    if (fields.length || !parsed.success) return { status: "error", code: "invalid", fields: [...new Set(fields)] };

    // Only the accepted domains, if the survey names any.
    const domains = emailDomains(settings);
    if (!full && domains.length && !domains.includes(parsed.data.email.split("@")[1] ?? "")) {
      return { status: "error", code: "domain", fields: ["email"] };
    }

    const email = full
      ? await claimDeviceKey(settings.id)
      : anonymous
        ? fingerprint(settings.id, parsed.data.email)
        : parsed.data.email;
    const scope = scopeOf(session?.id ?? null);
    const duplicate = full
      ? session ? "duplicateDeviceSession" : "duplicateDevice"
      : session ? "duplicateSession" : "duplicate";

    const editionId = settings.id;
    if (await db.response.findUnique({ where: { editionId_email_scope: { editionId, email, scope } }, select: { id: true } })) {
      return { status: "error", code: duplicate };
    }

    // 3. Save. The unique index (year + email + scope) is the real guard against double submissions.
    const data = {
      editionId,
      name: anonymous ? "" : tidyName(parsed.data.name, locale),
      email,
      scope,
      mode: settings.mode,
      sessionId: session?.id ?? null,
      talks: session ? sessionTalks(session) : [],
      sessionStartsAt: session?.startsAt ?? null,
      sessionEndsAt: session?.endsAt ?? null,
      answers,
      locale,
      certificateDate: session ? formatDate(session.startsAt, "en") : settings.certificateDate,
      certificateToken: newCertificateToken(),
      // Certificates switched off: kept back (no certificate, no mail) until the admin hands them out.
      // Anonymous: never a certificate. Certificates off: held back until the admin hands them out.
      ...(anonymous ? { emailStatus: "anonymous" } : !certificatesOn(settings) && { emailStatus: "held" }),
    };

    let response = null;
    for (let attempt = 0; !response && attempt < 5; attempt++) {
      try {
        response = await db.response.create({ data: { ...data, certificateNo: newCertificateNo(settings) } });
      } catch (error) {
        if (isUniqueError(error, "email")) return { status: "error", code: duplicate };
        if (!isUniqueError(error, "certificateNo")) throw error;
      }
    }
    if (!response) throw new Error("Could not allocate a certificate number");

    if (response.emailStatus === "held" || response.emailStatus === "anonymous") {
      return { status: "success", certificate: false, name: response.name, email: anonymous ? "" : response.email, certificateNo: "", token: "" };
    }

    // 4. Queue the certificate e-mail (sent in the background, retried on failure).
    await queueCertificateMail(response.id).catch((error) => console.error("[survey] could not queue the mail:", error));

    return {
      status: "success",
      certificate: true,
      name: response.name,
      email: response.email,
      certificateNo: response.certificateNo,
      token: response.certificateToken,
    };
  } catch (error) {
    console.error("[survey] submission failed:", error);
    return { status: "error", code: "server" };
  }
}
