import { siteUrl } from "@/config/url";
import { requireAdmin } from "@/lib/admin";
import { adminEdition, surveyPath } from "@/lib/editions";
import { Card, PageHeader } from "@/components/admin/ui";
import QrCard from "@/components/admin/QrCard";

export const metadata = { title: "QR Kod" };

export default async function QrPage() {
  await requireAdmin();
  const edition = await adminEdition();
  const path = surveyPath(edition);
  return (
    <>
      <PageHeader
        title={`QR Kod · ${edition.event.name} ${edition.year}`}
        description="Okutulduğunda bu yılın Etkinlik Memnuniyet Anketi sayfasını açan QR kod. Salona asmak veya slayta koymak için PNG olarak indirin."
      />
      {path ? (
        <QrCard
          url={`${siteUrl}${path}`}
          name={edition.eventName || edition.event.name}
          fileName={`${edition.event.name}-${edition.year}`.replace(/[^\w.-]+/g, "-")}
        />
      ) : (
        <Card>
          <p className="text-sm text-ink">
            CONFDSA anketi her zaman <strong>/anket</strong> adresinde, konferansın güncel yılı için açılır. Bu yıl güncel yıl
            olmadığı için QR kodu yok; yanıtları Yanıtlar sayfasında durur. Güncel yılı Etkinlikler ve Yıllar sayfasından
            değiştirebilirsiniz.
          </p>
        </Card>
      )}
    </>
  );
}
