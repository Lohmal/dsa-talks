import Link from "next/link";
import { certificateIssuable, certificatesOn, visibleEdition } from "@/lib/editions";
import { requireAdmin } from "@/lib/admin";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Mail, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { responseAverage, scopeLabel } from "@/lib/stats";
import { getQuestionScales } from "@/lib/survey";
import { formatDateTime, formatRange } from "@/lib/time";
import { Badge, Card, PageHeader, buttonClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { deleteResponse, resendCertificate } from "@/app/(event)/admin/actions";
import DownloadButton from "@/components/admin/DownloadButton";

export const metadata = { title: "Yanıt" };


export default async function ResponsePage({ params }: PageProps<"/admin/responses/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const response = /^[a-f0-9]{24}$/.test(id) ? await db.response.findUnique({ where: { id } }) : null;
  // Only answers to a year this admin sees.
  const edition = response && (await visibleEdition(response.editionId));
  if (!response || !edition) notFound();
  const certificates = !!edition && certificatesOn(edition);
  // The names of the points, from the question's scale while it still has as many points.
  const scales = await getQuestionScales(response.editionId);
  const pointName = (questionId: string, points: number, rating: number) => {
    const scale = scales.get(questionId);
    return scale && scale.points.length === points ? scale.points[rating - 1]?.tr : undefined;
  };

  const avg = responseAverage(response);
  const certificate = `/api/certificate/${response.certificateToken}`;
  const details = [
    ...(response.emailStatus === "anonymous" ? [] : [{ label: "E-posta", value: response.email }]),
    { label: "Gönderim", value: formatDateTime(response.createdAt) },
    { label: "Kapsam", value: scopeLabel(response) },
    ...(response.sessionStartsAt && response.sessionEndsAt
      ? [{ label: "Oturum saati", value: formatRange(response.sessionStartsAt, response.sessionEndsAt, "tr") }]
      : []),
    { label: "Sertifika no", value: response.certificateNo },
    { label: "Form dili", value: response.locale === "en" ? "İngilizce" : "Türkçe" },
  ];

  return (
    <>
      <Link href="/admin/responses" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Yanıtlar
      </Link>
      <PageHeader
        title={response.name || "Anonim katılımcı"}
        description={avg === null ? "Puanlı soru yanıtı yok." : `Ortalama puan: ${avg.toFixed(2)} / 5`}
        actions={
          // No certificate while it is held back (certificates were off when this person answered).
          certificateIssuable(response.emailStatus) && (
            <>
              <DownloadButton href={`${certificate}?download=1`} fileName={`Certificate-${response.certificateNo}.pdf`}>
                Sertifikayı indir (PDF)
              </DownloadButton>
              <a href={`${certificate}?format=png`} target="_blank" className={buttonClass("outline")}>
                <ExternalLink className="size-4" /> PNG olarak aç
              </a>
            </>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <Card title="Cevaplar" padded={false}>
          <ol className="divide-y divide-line">
            {response.answers.map((answer, index) => (
              <li key={`${answer.questionId}-${index}`} className="px-5 py-4 sm:px-6">
                <p className="font-semibold text-ink">
                  <span className="mr-2 font-black text-brand">{index + 1}</span>
                  {answer.textTr}
                </p>
                {answer.type === "RATING" ? (
                  <p className="mt-2 flex items-center gap-3 text-sm">
                    <span className="flex gap-1">
                      {Array.from({ length: answer.scale ?? 5 }, (_, i) => i + 1).map((n) => (
                        <span
                          key={n}
                          className={`h-2 w-6 rounded-full ${answer.rating && n <= answer.rating ? "bg-ink" : "bg-line"}`}
                        />
                      ))}
                    </span>
                    <span className="font-bold text-ink">
                      {answer.rating ?? "–"} <span className="font-medium text-muted">/ {answer.scale ?? 5}</span>
                    </span>
                    <span className="text-muted">
                      {answer.rating ? pointName(answer.questionId, answer.scale ?? 5, answer.rating) : "Yanıtlanmadı"}
                    </span>
                  </p>
                ) : answer.type === "CHOICE" ? (
                  <div className="mt-2">
                    {answer.choices.length === 0 && !answer.text ? (
                      <p className="text-sm text-muted">Seçim yapılmadı.</p>
                    ) : (
                      <ul className="flex flex-wrap gap-2">
                        {answer.choices.map((choice) => (
                          <li key={choice.tr} className="rounded-full bg-ink px-3 py-1 text-xs font-bold text-white">
                            {choice.tr}
                          </li>
                        ))}
                        {answer.text && (
                          <li className="rounded-full bg-surface px-3 py-1 text-xs font-semibold text-ink ring-1 ring-line">
                            Diğer: {answer.text}
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm text-ink">
                    {answer.text || <span className="text-muted">Yanıt yazılmadı.</span>}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </Card>

        <div className="space-y-6">
          <Card title="Bilgiler" padded={false}>
            <dl className="divide-y divide-line text-sm">
              {details.map(({ label, value }) => (
                <div key={label} className="px-5 py-3">
                  <dt className="text-xs font-bold uppercase tracking-wider text-muted">{label}</dt>
                  <dd className="mt-0.5 wrap-break-word font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card title="Sertifika e-postası">
            <div className="flex items-center gap-2">
              {response.emailStatus === "sent" ? (
                <Badge tone="green">Gönderildi</Badge>
              ) : response.emailStatus === "failed" ? (
                <Badge tone="red">Gönderilemedi</Badge>
              ) : response.emailStatus === "sending" ? (
                <Badge tone="amber">Gönderiliyor</Badge>
              ) : response.emailStatus === "held" ? (
                <Badge>Sertifika verilmedi</Badge>
              ) : response.emailStatus === "anonymous" ? (
                <Badge>Anonim yanıt</Badge>
              ) : (
                <Badge tone="amber">Sırada</Badge>
              )}
              {response.emailSentAt && <span className="text-sm text-muted">{formatDateTime(response.emailSentAt)}</span>}
            </div>
            {response.emailStatus === "pending" && response.emailNextAt && (
              <p className="mt-2 text-xs text-muted">
                Yeniden deneme: {formatDateTime(response.emailNextAt)} ({response.emailAttempts ?? 0}. deneme başarısız oldu)
              </p>
            )}
            {response.emailStatus === "held" && (
              <p className="mt-2 text-xs text-muted">
                Bu kişi anketi sertifika kapalıyken doldurdu; sertifikası yok.
                {!certificates && " Sertifika bu yıl için kapalı; vermek için önce Anket Ayarları → Sertifika'dan açın."}
              </p>
            )}
            {response.emailError && <p className="mt-3 wrap-break-word text-xs text-brand">{response.emailError}</p>}
            {response.emailStatus === "anonymous" && (
              <p className="mt-2 text-xs text-muted">Anket anonim; kimin yanıtı olduğu bilinmiyor, sertifika verilemez.</p>
            )}
            {response.emailStatus !== "anonymous" && certificates && (
            <ActionForm action={resendCertificate} className="mt-4">
              <input type="hidden" name="id" value={response.id} />
              <SubmitButton
                tone="navy"
                className="w-full"
                confirm={response.emailStatus === "held" ? "Bu kişiye sertifika verilip e-postayla gönderilsin mi?" : undefined}
              >
                <Mail className="size-4" /> {response.emailStatus === "held" ? "Sertifika ver ve gönder" : "Sertifikayı tekrar gönder"}
              </SubmitButton>
            </ActionForm>
            )}
          </Card>

          <Card title="Yanıtı sil">
            <p className="text-sm text-muted">
              Yanıt ve sertifika kaydı kalıcı olarak silinir. Kişi aynı kapsamda anketi yeniden doldurabilir.
            </p>
            <ActionForm action={deleteResponse} className="mt-4">
              <input type="hidden" name="id" value={response.id} />
              <SubmitButton tone="danger" className="w-full" confirm={`${response.name} adlı kişinin yanıtı silinsin mi?`}>
                <Trash2 className="size-4" /> Yanıtı sil
              </SubmitButton>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
