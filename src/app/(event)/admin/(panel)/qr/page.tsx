import { siteUrl } from "@/config/url";
import { requireAdmin } from "@/lib/admin";
import { onList } from "@/lib/access";
import { db } from "@/lib/db";
import { adminEdition, editionFileSlug, editionLabel, surveyPath } from "@/lib/editions";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
import QrCard from "@/components/admin/QrCard";

export const metadata = { title: "QR Kod" };

export default async function QrPage() {
  const viewer = await requireAdmin();
  const edition = await adminEdition();
  const path = surveyPath(edition);
  const siblings = (
    await db.edition.findMany({
      where: { eventId: edition.eventId, year: edition.year, id: { not: edition.id } },
      orderBy: { createdAt: "asc" },
    })
  ).filter((sibling) => onList(viewer, sibling));

  const displayName = (item: typeof edition) =>
    item.label ? `${item.eventName || item.event.name} · ${item.label}` : item.eventName || item.event.name;

  return (
    <>
      <PageHeader
        title={`QR Kod · ${editionLabel(edition)}`}
        description="Okutulduğunda bu anketin sayfasını açan QR kod. Salona asmak veya slayta koymak için PNG olarak indirin."
      />
      {path ? (
        <QrCard url={`${siteUrl}${path}`} name={displayName(edition)} fileName={editionFileSlug(edition)} />
      ) : (
        <Card>
          <p className="text-sm text-ink">
            CONFDSA anketi her zaman <strong>/anket</strong> adresinde, konferansın güncel yılı için açılır. Bu yıl güncel yıl
            olmadığı için QR kodu yok; yanıtları Yanıtlar sayfasında durur. Güncel yılı Etkinlikler ve Yıllar sayfasından
            değiştirebilirsiniz.
          </p>
        </Card>
      )}

      {siblings.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-ink">
              {edition.event.name} {edition.year} – diğer anketler
            </h2>
            <p className="text-sm text-muted">
              Aynı yıl altında açılmış diğer anketlerin ayrı linkleri ve QR kodları. Her birinin açık/kapalı durumu kendi Anket Ayarları’ndan yönetilir.
            </p>
          </div>
          {siblings.map((sibling) => {
            const full = { ...sibling, event: edition.event };
            const siblingPath = surveyPath(full);
            if (!siblingPath) return null;
            return (
              <div key={sibling.id} className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-extrabold text-ink">{editionLabel(full)}</h3>
                  <Badge tone={sibling.isOpen ? "green" : "gray"}>{sibling.isOpen ? "Açık" : "Kapalı"}</Badge>
                </div>
                <QrCard url={`${siteUrl}${siblingPath}`} name={displayName(full)} fileName={editionFileSlug(full)} />
              </div>
            );
          })}
        </section>
      )}
    </>
  );
}
