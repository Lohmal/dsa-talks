import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/admin";
import { isSuper } from "@/lib/access";
import { adminEdition, editionLabel, editionPath, listDepartments, surveyPath, visibleEvents } from "@/lib/editions";
import AdminNav from "@/components/admin/AdminNav";
import { ShownEditionProvider } from "@/components/admin/forms";

const surveysOnly = async () => !(await visibleEvents()).some((event) => !event.surveyOnly);
// The panel is named after the chosen year: its event, or "Ders Anketi" for a course survey.
const brandOf = (edition: { event: { name: string; surveyOnly: boolean | null } }) =>
  edition.event.surveyOnly ? null : edition.event.name;

export async function generateMetadata(): Promise<Metadata> {
  const name = `${brandOf(await adminEdition()) ?? "Ders Anketi"} Yönetim`;
  return { title: { default: name, template: `%s | ${name}` }, robots: { index: false, follow: false } };
}

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireAdmin();
  const [edition, events, boxes] = await Promise.all([adminEdition(), visibleEvents(), listDepartments()]);
  // In the chooser each event sits under its box (events first, samples last), with headings
  // as soon as there is more than one box.
  const rank = (id?: string | null) => {
    const box = boxes.find((b) => b.id === id);
    return box ? (box.kind === "EVENTS" ? 0 : box.kind === "COURSES" ? 1 : 2) * 1000 + boxes.indexOf(box) : 3000;
  };
  const sorted = [...events].sort((a, b) => rank(a.departmentId) - rank(b.departmentId));
  const grouped = new Set(sorted.map((event) => event.departmentId)).size > 1;
  const editions = sorted.flatMap((event) =>
    event.editions.map((e) => ({
      id: e.id,
      label: `${editionLabel({ ...e, event })}${e.year === event.currentYear ? " (güncel)" : ""}`,
      group: grouped ? (boxes.find((b) => b.id === event.departmentId)?.name ?? "Bölümsüz") : undefined,
    })),
  );
  const courseBoxes = new Set(boxes.filter((box) => box.kind === "COURSES").map((box) => box.id));

  return (
    <div className="min-h-svh bg-surface lg:grid lg:grid-cols-[auto_1fr]">
      <AdminNav
        user={user}
        editions={editions}
        hasCourses={events.some((event) => event.surveyOnly && courseBoxes.has(event.departmentId ?? ""))}
        surveysOnly={await surveysOnly()}
        superadmin={isSuper(user)}
        brand={brandOf(edition)}
        collapsed={(await cookies()).get("admin-nav")?.value === "closed"}
        current={{
          id: edition.id,
          label: editionLabel(edition),
          siteHref: edition.event.surveyOnly ? null : editionPath(edition),
          surveyHref: surveyPath(edition),
        }}
      />
      <main className="min-w-0 px-4 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-6xl space-y-6">
          <ShownEditionProvider value={edition.id}>{children}</ShownEditionProvider>
        </div>
      </main>
    </div>
  );
}
