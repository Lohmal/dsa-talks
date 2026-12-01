import type { Metadata } from "next";
import EventFrame from "@/components/EventFrame";
import { loadEventYear } from "@/lib/eventPages";
import { db } from "@/lib/db";
import { getEdition, certificateIssuable } from "@/lib/editions";
import { responseTalks } from "@/lib/talks";
import { formatDate } from "@/lib/time";
import VerifyView, { type VerifiedCertificate } from "@/components/VerifyView";

export const metadata: Metadata = {
  title: "Sertifika Doğrulama | CONFDSA",
  description: "CONFDSA ve etkinlik sertifikalarının doğrulanması – Certificate verification",
  robots: { index: false, follow: false },
};

// /dogrula?no=DSAT-2026-XXXXXX – linked from the QR code and the number on each certificate of
// every event and year.
// Shows only what is printed on the certificate itself (no e-mail or answers).
export default async function VerifyPage({ searchParams }: PageProps<"/dogrula">) {
  const raw = (await searchParams).no;
  const query = (typeof raw === "string" ? raw : "").trim().toUpperCase().slice(0, 40);

  let certificate: VerifiedCertificate | null = null;
  if (query) {
    const response = await db.response.findUnique({
      where: { certificateNo: query },
      select: {
        editionId: true,
        name: true,
        certificateNo: true,
        emailStatus: true,
        certificateDate: true,
        createdAt: true,
        talks: true,
        speaker: true,
        talkTitleTr: true,
        talkTitleEn: true,
      },
    });
    // Held back while certificates were off: not issued, so not valid.
    if (response && certificateIssuable(response.emailStatus)) {
      const edition = await getEdition(response.editionId);
      certificate = {
        event: edition ? `${edition.eventName || edition.event.name} ${edition.year}` : "",
        name: response.name,
        certificateNo: response.certificateNo,
        date: response.certificateDate,
        issued: { tr: formatDate(response.createdAt, "tr"), en: formatDate(response.createdAt, "en") },
        talks: responseTalks(response).map((talk) => ({ speaker: talk.speaker, title: { tr: talk.titleTr, en: talk.titleEn } })),
      };
    }
  }

  const { content, base } = await loadEventYear("dsatalks");
  return (
    <EventFrame content={content} base={base}>
      <VerifyView query={query} certificate={certificate} />
    </EventFrame>
  );
}
