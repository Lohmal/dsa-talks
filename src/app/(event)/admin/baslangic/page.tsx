import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { eventForms, newEventCopyOptions } from "@/lib/adminEvents";
import { Card, PageHeader } from "@/components/admin/ui";
import NewEventForm from "@/components/admin/NewEventForm";
import { createEvent, logout } from "@/app/(event)/admin/actions";

export const metadata = { title: "Başlangıç | Anket Yönetim", robots: { index: false, follow: false } };

// Where the panel sends an admin who sees no survey yet (src/lib/editions.ts adminEdition):
// they open their first course survey here, or ask a superadmin for a box.
export default async function StartPage() {
  const forms = await eventForms();
  if (forms.visible.length > 0) redirect("/admin");

  return (
    <main className="min-h-svh bg-surface px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <PageHeader
          title={`Hoş geldiniz, ${forms.viewer.name}`}
          description="Henüz görebildiğiniz bir anket yok."
          actions={
            <form action={logout}>
              <button className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-muted ring-1 ring-line hover:text-ink">
                <LogOut className="size-4" /> Çıkış
              </button>
            </form>
          }
        />
        {forms.creatable.length > 0 ? (
          <Card
            title={forms.creatable.some((box) => box.kind === "EVENTS") ? "Etkinlik veya ders anketi oluştur" : "Ders anketi oluştur"}
            description="Örnek anketlerden birini kopyalayarak hızlıca başlayabilirsiniz. Oluşturduktan sonra panel açılır."
          >
            <NewEventForm
              action={createEvent}
              defaultYear={new Date().getFullYear()}
              copyOptions={newEventCopyOptions(forms)}
              boxes={forms.creatable}
              members={forms.members}
            />
          </Card>
        ) : (
          <Card title="Bölüm bekleniyor">
            <p className="text-sm text-muted">
              Hesabınıza henüz bir bölüm verilmemiş. Bir süper adminden sizi bir bölüme eklemesini isteyin; eklendiğinde bu
              sayfayı yenileyin.
            </p>
          </Card>
        )}
      </div>
    </main>
  );
}
