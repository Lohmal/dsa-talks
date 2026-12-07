import type { Metadata } from "next";
import { requireAdmin } from "@/lib/admin";
import { adminEdition, editionLabel, editionPath, listEvents, surveyPath } from "@/lib/editions";
import AdminNav from "@/components/admin/AdminNav";

export const metadata: Metadata = {
  title: { default: "Yönetim | CONFDSA", template: "%s | CONFDSA Yönetim" },
  robots: { index: false, follow: false },
};

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  const [edition, events] = await Promise.all([adminEdition(), listEvents()]);
  // Events first, then the survey-only ones (courses), each under its heading in the chooser.
  // Headings only when there is a survey-only event at all.
  const grouped = events.some((event) => event.surveyOnly);
  const group = (event: (typeof events)[number]) => (!grouped ? undefined : event.surveyOnly ? "Ders anketleri" : "Etkinlikler");
  const editions = [...events]
    .sort((a, b) => Number(!!a.surveyOnly) - Number(!!b.surveyOnly))
    .flatMap((event) =>
      event.editions.map((e) => ({
        id: e.id,
        label: `${editionLabel({ ...e, event })}${e.year === event.currentYear ? " (güncel)" : ""}`,
        group: group(event),
      })),
    );

  return (
    <div className="min-h-svh bg-surface lg:grid lg:grid-cols-[17rem_1fr]">
      <AdminNav
        user={user}
        editions={editions}
        hasCourses={grouped}
        current={{
          id: edition.id,
          label: editionLabel(edition),
          siteHref: edition.event.surveyOnly ? null : editionPath(edition),
          surveyHref: surveyPath(edition),
        }}
      />
      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl space-y-6">{children}</div>
      </main>
    </div>
  );
}
