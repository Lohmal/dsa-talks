import { notFound } from "next/navigation";
import Link from "next/link";
import { FolderPlus, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isSuper, roleOf } from "@/lib/access";
import { listDepartments, listEvents } from "@/lib/editions";
import { Badge, Card, EmptyState, Field, PageHeader, buttonClass, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { createDepartment, deleteDepartment, renameDepartment } from "@/app/(event)/admin/actions";

export const metadata = { title: "Bölümler" };

// Course departments of the panel: superadmins only. System boxes (Etkinlikler, Örnek Anketler)
// live on their own pages and are kept out of this list.
export default async function DepartmentsPage() {
  if (!isSuper(await requireAdmin())) notFound();
  const [boxes, events, users, counts] = await Promise.all([
    listDepartments(),
    listEvents(),
    db.user.findMany({ select: { role: true, departmentIds: true } }),
    db.response.groupBy({ by: ["editionId"], _count: { _all: true } }),
  ]);
  const courseBoxes = boxes.filter((box) => box.kind === "COURSES");
  const responsesOf = (id: string) => counts.find((c) => c.editionId === id)?._count._all ?? 0;

  return (
    <>
      <PageHeader
        title="Bölümler"
        description="Ders anketleri bölümlerde durur. Bir admin yalnızca kendisine verilen bölümleri görür; bölümü geri almak içindeki derslere erişimi kapatır. Bölümleri Yöneticiler sayfasından verirsiniz."
      />

      <Card padded={false}>
        {courseBoxes.length === 0 ? (
          <div className="p-5 sm:p-6">
            <EmptyState>Henüz bölüm yok. Aşağıdan yeni bir bölüm ekleyebilirsiniz.</EmptyState>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {courseBoxes.map((box) => {
              const inside = events.filter((event) => event.departmentId === box.id);
              const holders = users.filter((user) => roleOf(user) === "ADMIN" && user.departmentIds.includes(box.id)).length;
              const deptResponses = inside.reduce(
                (sum, event) => sum + event.editions.reduce((s, edition) => s + responsesOf(edition.id), 0),
                0,
              );
              const deleteConfirm =
                deptResponses > 0
                  ? `${box.name} silinsin mi? İçindeki ${inside.length} ders, bütün anketleri, soruları ve ${deptResponses} yanıt kalıcı olarak silinir (verilmiş sertifikalar artık doğrulanamaz). Adminlerden de kaldırılır. Bu geri alınamaz.`
                  : inside.length > 0
                    ? `${box.name} silinsin mi? İçindeki ${inside.length} ders, bütün anketleri ve soruları kalıcı olarak silinir. Adminlerden de kaldırılır. Bu geri alınamaz.`
                    : `${box.name} silinsin mi? Adminlerden de kaldırılır.`;
              return (
                <li key={box.id} className="space-y-3 px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-extrabold text-ink">{box.name}</span>
                      <Badge tone="green">Ders anketleri</Badge>
                      <span className="text-sm text-muted">
                        {inside.length} ders · {holders} admin
                      </span>
                    </div>
                    <ActionForm action={deleteDepartment}>
                      <input type="hidden" name="id" value={box.id} />
                      <SubmitButton tone="danger" size="sm" confirm={deleteConfirm}>
                        <Trash2 className="size-4" /> Sil
                      </SubmitButton>
                    </ActionForm>
                  </div>
                  <p className="text-sm text-muted">
                    {inside.length > 0 ? inside.map((event) => event.name).join(" · ") : "Henüz ders yok."}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/events?box=${box.id}#yeni`} className={buttonClass("outline", "sm")}>
                      <Plus className="size-4" /> Ders ekle
                    </Link>
                    <Link href={`/admin/users?box=${box.id}`} className={buttonClass("outline", "sm")}>
                      <UserPlus className="size-4" /> {holders === 0 ? "Admin ata" : "Admin ekle"}
                    </Link>
                  </div>
                  <details>
                    <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline [&::-webkit-details-marker]:hidden">
                      <Pencil className="size-3.5" /> Düzenle
                    </summary>
                    <ActionForm action={renameDepartment} className="mt-3 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="id" value={box.id} />
                      <Field label="Bölüm adı">
                        <input name="name" required defaultValue={box.name} className={`${inputClass} sm:w-80`} />
                      </Field>
                      <SubmitButton tone="navy" size="sm">
                        Kaydet
                      </SubmitButton>
                    </ActionForm>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Bölüm ekle" actions={<FolderPlus className="size-5 text-brand" />}>
        <ActionForm action={createDepartment} className="space-y-4">
          <Field label="Ad" hint="Örn. İstatistik Bölümü">
            <input name="name" required className={`${inputClass} sm:max-w-md`} />
          </Field>
          <SubmitButton>
            <FolderPlus className="size-4" /> Bölümü ekle
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
