"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getQuestions, GRACE_MS, tidyName } from "@/lib/survey";
import { getEdition } from "@/lib/editions";
import { formatDate } from "@/lib/time";
import { newCertificateNo, newCertificateToken } from "@/lib/certificates";
import { queueCertificateMail } from "@/lib/mailQueue";
import { certificatesOn } from "@/lib/editions";
import { sessionTalks } from "@/lib/talks";
import type { SubmitResult } from "@/components/survey/types";

const details = z.object({
  name: z.string().trim().min(3).max(120),
  email: z.email().max(200),
});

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
    const parsed = details.safeParse({
      name: formData.get("name"),
      email: String(formData.get("email") ?? "").trim().toLowerCase(),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) fields.push(String(issue.path[0]));
    }

    const questions = await getQuestions(settings.id);
    const answers = questions.map((question) => {
      const raw = formData.get(`q_${question.id}`);
      const base = { questionId: question.id, type: question.type, textTr: question.textTr, textEn: question.textEn };
      if (question.type === "RATING") {
        const rating = Number(raw);
        const valid = Number.isInteger(rating) && rating >= 1 && rating <= 5;
        if (!valid && question.required) fields.push(question.id);
        return { ...base, rating: valid ? rating : null, text: null, choices: [] };
      }
      if (question.type === "CHOICE") {
        // Ticked options arrive as their index; the answer keeps the option texts themselves.
        const choices = [...new Set(formData.getAll(`q_${question.id}`).map(Number))]
          .filter((i) => Number.isInteger(i) && question.options[i])
          .map((i) => ({ tr: question.options[i].tr, en: question.options[i].en }));
        const other = question.allowOther
          ? String(formData.get(`q_${question.id}_other`) ?? "").trim().slice(0, 300)
          : "";
        if (!choices.length && !other && question.required) fields.push(question.id);
        return { ...base, rating: null, text: other || null, choices };
      }
      const text = String(raw ?? "").trim().slice(0, 3000);
      if (!text && question.required) fields.push(question.id);
      return { ...base, rating: null, text: text || null, choices: [] };
    });

    // The KVKK information notice must have been acknowledged.
    if (formData.get("kvkk") !== "on") fields.push("kvkk");

    if (fields.length || !parsed.success) return { status: "error", code: "invalid", fields: [...new Set(fields)] };

    const email = parsed.data.email;
    const scope = session ? `session:${session.id}` : "event";
    const duplicate = session ? "duplicateSession" : "duplicate";

    const editionId = settings.id;
    if (await db.response.findUnique({ where: { editionId_email_scope: { editionId, email, scope } }, select: { id: true } })) {
      return { status: "error", code: duplicate };
    }

    // 3. Save. The unique index (year + email + scope) is the real guard against double submissions.
    const data = {
      editionId,
      name: tidyName(parsed.data.name, locale),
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
      ...(!certificatesOn(settings) && { emailStatus: "held" }),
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

    if (response.emailStatus === "held") {
      return { status: "success", certificate: false, name: response.name, email: response.email, certificateNo: "", token: "" };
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
