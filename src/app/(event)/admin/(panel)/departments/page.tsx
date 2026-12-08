import { notFound } from "next/navigation";
import Link from "next/link";
import { FolderPlus, Plus, Trash2, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isSuper, roleOf } from "@/lib/access";
import { listDepartments, listEvents } from "@/lib/editions";
import { Badge, Card, Field, PageHeader, buttonClass, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { createDepartment, deleteDepartment, renameDepartment } from "@/app/(event)/admin/actions";

export const metadata = { title: "Bölümler" };

const kinds = { EVENTS: "Etkinlikler", COURSES: "Ders anketleri", SAMPLES: "Örnek anketler" } as const;

// The boxes (departments) of the panel: superadmins only. An admin sees only the events and
// courses of the boxes given to them on the Yöneticiler page.
export default async function DepartmentsPage() {
  if (!isSuper(await requireAdmin())) notFound();
  const [boxes, events, users] = await Promise.all([
    listDepartments(),
    listEvents(),
    db.user.findMany({ select: { role: true, departmentIds: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Bölümler"
        description="Etkinlikler ve ders anketleri bölümlerde durur. Bir admin yalnızca kendisine verilen bölümleri görür; bölümü geri almak içindeki her şeyi kapatır. Bölümleri Yöneticiler sayfasından verirsiniz."
      />

      <Card padded={false}>
        <ul className="divide-y divide-line">
          {boxes.map((box) => {
            const inside = events.filter((event) => event.departmentId === box.id);
            const holders = users.filter((user) => roleOf(user) === "ADMIN" && user.departmentIds.includes(box.id)).length;
            return (
              <li key={box.id} className="space-y-3 px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-extrabold text-ink">{box.name}</span>
                  <Badge tone={box.kind === "EVENTS" ? "navy" : box.kind === "SAMPLES" ? "gray" : "green"}>{kinds[box.kind]}</Badge>
                  <span className="text-sm text-muted">
                    {box.kind === "SAMPLES"
                      ? `${inside.length} örnek`
                      : `${inside.length} ${box.kind === "EVENTS" ? "etkinlik" : "ders"} · ${holders} admin`}
                  </span>
                </div>
                {inside.length > 0 && <p className="text-sm text-muted">{inside.map((event) => event.name).join(" · ")}</p>}
                {box.kind !== "SAMPLES" && (
                  <div className="flex flex-wrap items-center gap-2">
                    {inside.length === 0 && (
                      <span className="text-sm text-muted">Henüz {box.kind === "EVENTS" ? "etkinlik" : "ders"} yok.</span>
                    )}
                    <Link href={`/admin/events?box=${box.id}#yeni`} className={buttonClass("outline", "sm")}>
                      <Plus className="size-4" /> {box.kind === "EVENTS" ? "Etkinlik ekle" : "Ders ekle"}
                    </Link>
                    <Link href={`/admin/users?box=${box.id}`} className={buttonClass("outline", "sm")}>
                      <UserPlus className="size-4" /> {holders === 0 ? "Admin ata" : "Admin ekle"}
                    </Link>
                  </div>
                )}
                <div className="flex flex-wrap items-end gap-2">
                  <ActionForm action={renameDepartment} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="id" value={box.id} />
                    <Field label="Ad">
                      <input name="name" defaultValue={box.name} className={`${inputClass} sm:w-80`} />
                    </Field>
                    <SubmitButton tone="navy" size="sm">
                      Kaydet
                    </SubmitButton>
                  </ActionForm>
                  {box.kind !== "SAMPLES" && inside.length === 0 && (
                    <ActionForm action={deleteDepartment}>
                      <input type="hidden" name="id" value={box.id} />
                      <SubmitButton tone="danger" size="sm" confirm={`${box.name} silinsin mi? Adminlerden de kaldırılır.`}>
                        <Trash2 className="size-4" /> Sil
                      </SubmitButton>
                    </ActionForm>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Bölüm ekle" actions={<FolderPlus className="size-5 text-brand" />}>
        <ActionForm action={createDepartment} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ad" hint="Örn. İstatistik Bölümü">
              <input name="name" required className={inputClass} />
            </Field>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-bold text-ink">Tür</legend>
              {(["COURSES", "EVENTS"] as const).map((kind) => (
                <label key={kind} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                  <input type="radio" name="kind" value={kind} defaultChecked={kind === "COURSES"} className="size-4 accent-brand" />
                  {kinds[kind]}
                  <span className="text-xs font-medium text-muted">
                    {kind === "COURSES" ? "yalnızca anket, sitede görünmez" : "sitede sayfası olan etkinlikler"}
                  </span>
                </label>
              ))}
            </fieldset>
          </div>
          <SubmitButton>
            <FolderPlus className="size-4" /> Bölümü ekle
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
