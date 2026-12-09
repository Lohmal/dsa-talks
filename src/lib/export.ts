import "server-only";
import ExcelJS from "exceljs";
import type { QuestionType } from "@prisma/client";
import { db } from "./db";
import { getQuestionScales, getQuestions } from "./survey";
import { choiceStats, ratingStats, responseAverage, scopeLabel, scopeWhere } from "./stats";
import { formatDateTime, formatRange } from "./time";

const NAVY = "FF13224B";
const RED = "FFD7182A";

// The Excel file behind “Excel olarak indir”: every response of a year plus a summary sheet.
export async function buildResponsesWorkbook(editionId: string, scope: string) {
  const [responses, questions, scales] = await Promise.all([
    db.response.findMany({ where: scopeWhere(editionId, scope), orderBy: { createdAt: "asc" } }),
    getQuestions(editionId),
    getQuestionScales(editionId),
  ]);
  const stats = ratingStats(responses, questions, scales);
  const pointsOf = new Map(stats.map((stat) => [stat.questionId, stat.points]));

  // Columns: current questions in their order, then questions that were deleted later.
  const columns = new Map<string, { text: string; type: QuestionType }>();
  for (const q of questions) columns.set(q.id, { text: q.textTr, type: q.type });
  for (const r of responses) {
    for (const a of r.answers) if (!columns.has(a.questionId)) columns.set(a.questionId, { text: a.textTr, type: a.type });
  }
  const questionColumns = [...columns.entries()];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "CONFDSA";
  workbook.created = new Date();

  // Sheet 1 – every response.
  const sheet = workbook.addWorksheet("Yanıtlar", { views: [{ state: "frozen", ySplit: 1, xSplit: 2 }] });
  sheet.columns = [
    { header: "Gönderim (TSİ)", key: "date", width: 20 },
    { header: "Ad Soyad", key: "name", width: 26 },
    { header: "E-posta", key: "email", width: 30 },
    { header: "Kapsam", key: "scope", width: 40 },
    { header: "Oturum saati", key: "session", width: 30 },
    { header: "Sertifika No", key: "certificateNo", width: 20 },
    { header: "E-posta durumu", key: "emailStatus", width: 16 },
    { header: "Form dili", key: "locale", width: 10 },
    { header: "Ortalama (5 üzerinden)", key: "average", width: 11 },
    ...questionColumns.map(([id, q], index) => ({
      header: `${index + 1}. ${q.text}${q.type === "RATING" ? ` (1–${pointsOf.get(id) ?? 5})` : ""}`,
      key: `q_${id}`,
      width: q.type === "RATING" ? 16 : q.type === "CHOICE" ? 50 : 60,
    })),
  ];

  const statusText: Record<string, string> = { sent: "Gönderildi", failed: "Başarısız", pending: "Sırada", sending: "Gönderiliyor", held: "Sertifika verilmedi", anonymous: "Anonim" };
  for (const r of responses) {
    const average = responseAverage(r);
    const row: Record<string, string | number | null> = {
      date: formatDateTime(r.createdAt),
      name: r.emailStatus === "anonymous" ? "Anonim" : r.name,
      email: r.emailStatus === "anonymous" ? "" : r.email,
      scope: scopeLabel(r),
      session: r.sessionStartsAt && r.sessionEndsAt ? formatRange(r.sessionStartsAt, r.sessionEndsAt, "tr") : "",
      certificateNo: r.emailStatus === "anonymous" ? "" : r.certificateNo,
      emailStatus: statusText[r.emailStatus] ?? r.emailStatus,
      locale: r.locale.toUpperCase(),
      average: average === null ? null : Math.round(average * 100) / 100,
    };
    for (const a of r.answers) {
      row[`q_${a.questionId}`] =
        a.type === "RATING"
          ? a.rating
          : a.type === "CHOICE"
            ? [...a.choices.map((c) => c.tr), ...(a.text ? [`Diğer: ${a.text}`] : [])].join("; ")
            : (a.text ?? "");
    }
    sheet.addRow(row);
  }

  styleHeader(sheet.getRow(1));
  sheet.getRow(1).height = 48;
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.columnCount } };
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    row.alignment = { vertical: "top", wrapText: true };
  });

  // Sheet 2 – average and how many gave each point, per rating question on its own scale
  // (the highest point first; the scale's names in the last column).
  const summary = workbook.addWorksheet("Özet");
  const most = Math.max(5, ...stats.map((stat) => stat.points));
  summary.columns = [
    { header: "Soru", key: "text", width: 60 },
    { header: "Ölçek", key: "points", width: 8 },
    { header: "Ortalama", key: "average", width: 12 },
    { header: "Yanıt", key: "count", width: 10 },
    ...Array.from({ length: most }, (_, i) => ({ header: `${most - i} puan`, key: `r${most - i}`, width: 10 })),
    { header: "Puanların adları", key: "labels", width: 60 },
  ];
  for (const stat of stats) {
    summary.addRow({
      text: stat.text,
      points: `1–${stat.points}`,
      average: stat.average === null ? null : Math.round(stat.average * 100) / 100,
      count: stat.count,
      ...Object.fromEntries(stat.distribution.map((n, i) => [`r${i + 1}`, n])),
      labels: stat.labels.map((label, i) => `${i + 1} = ${label}`).join("; "),
    });
  }
  styleHeader(summary.getRow(1));
  summary.getRow(1).height = 36;
  summary.addRow([]);
  summary.addRow([`Toplam yanıt: ${responses.length}`]).font = { bold: true };
  summary.addRow([`Oluşturulma: ${formatDateTime(new Date())} (TSİ)`]).font = { italic: true, color: { argb: "FF5B6478" } };

  // Sheet 3 – how often each option of the multiple-choice questions was picked.
  const choices = choiceStats(responses, questions);
  if (choices.length) {
    const sheet3 = workbook.addWorksheet("Konu tercihleri");
    sheet3.columns = [
      { header: "Soru / seçenek", key: "label", width: 60 },
      { header: "Seçen kişi", key: "count", width: 14 },
      { header: "Oran", key: "share", width: 10 },
    ];
    styleHeader(sheet3.getRow(1));
    for (const stat of choices) {
      sheet3.addRow({ label: stat.text, count: stat.respondents }).font = { bold: true, color: { argb: NAVY } };
      for (const option of stat.options) {
        sheet3.addRow({
          label: `   ${option.label}`,
          count: option.count,
          share: stat.respondents ? `%${Math.round((option.count / stat.respondents) * 100)}` : "",
        });
      }
      for (const other of stat.others) sheet3.addRow({ label: `   Diğer: ${other}` });
      sheet3.addRow({});
    }
  }

  return workbook.xlsx.writeBuffer();
}

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.alignment = { vertical: "middle", wrapText: true };
  row.eachCell((cell, column) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: column <= 2 ? RED : NAVY } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFFFFFFF" } } };
  });
}
