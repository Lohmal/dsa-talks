import Link from "next/link";
import { ChevronLeft, ChevronRight, Pencil, Trash2, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { DEFAULT_ADMIN } from "@/lib/bootstrap";
import { formatDateTime } from "@/lib/time";
import { canManageUser, isSuper, roleOf } from "@/lib/access";
import { listDepartments } from "@/lib/editions";
import { Badge, Card, Field, PageHeader, buttonClass, inputClass } from "@/components/admin/ui";
import SearchBox from "@/components/admin/SearchBox";
import PanelButtons from "@/components/admin/PanelButtons";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import RightsFields from "@/components/admin/RightsFields";
import { createUser, deleteUser, updateUser } from "@/app/(event)/admin/actions";

export const metadata = { title: "Yöneticiler" };

const PAGE_SIZE = 20;

// Superadmins see and manage everyone; an admin sees themselves and the admins whose boxes all
// lie within their own (src/lib/access.ts canManageUser).
export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const me = await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  // The Bölümler page links here to give a box to a new admin.
  const box = typeof params.box === "string" ? params.box : undefined;
  const [everyone, departments] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, createdAt: true, role: true, departmentIds: true },
    }),
    listDepartments(),
  ]);
  const needle = q.toLocaleLowerCase("tr");
  const found = everyone.filter(
    (user) =>
      (user.id === me.id || canManageUser(me, user)) &&
      (!needle || `${user.name} ${user.email}`.toLocaleLowerCase("tr").includes(needle)),
  );
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const users = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageLink = (to: number) => `/admin/users?${new URLSearchParams({ ...(q && { q }), page: String(to) })}`;
  const superadmins = everyone.filter((user) => roleOf(user) === "SUPERADMIN").length;
  // The boxes this admin may hand out: their own, or every box but the samples for superadmins.
  const givable = departments.filter((box) => box.kind !== "SAMPLES" && (isSuper(me) || me.departmentIds.includes(box.id)));
  const boxName = (id: string) => departments.find((box) => box.id === id)?.name;

  // For an admin the boxes they may see; for a superadmin the boxes their lists show (they still
  // manage everything). A superadmin chooses theirs here too, but never changes their own role.
  const rights = (user?: (typeof users)[number]) => (
    <RightsFields
      // Drawn anew once saved, so the ticks follow the stored boxes (a form resets after saving).
      key={user ? `${roleOf(user)}:${user.departmentIds.join(",")}` : "new"}
      showRole={isSuper(me) && user?.id !== me.id}
      role={user ? roleOf(user) : "ADMIN"}
      adminBoxes={givable}
      allBoxes={departments}
      picked={user?.departmentIds ?? (box && givable.some((b) => b.id === box) ? [box] : [])}
      seenBoxesLabel={
        user && roleOf(user) === "SUPERADMIN" ? (user.id === me.id ? "Görmek istediğim bölümler" : "Görmek istediği bölümler") : undefined
      }
    />
  );

  return (
    <>
      <PageHeader
        title="Yöneticiler"
        description={
          isSuper(me)
            ? "Yönetim paneline giriş yapabilen kişiler. Süper adminler her şeyi görür; adminler yalnızca verilen bölümleri."
            : "Siz ve bölümlerinizdeki adminler. Yalnızca kendi bölümlerinizi verebilirsiniz."
        }
      />

      {users.some((u) => u.email === DEFAULT_ADMIN.email) && (
        <div className="rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-900 ring-1 ring-amber-200 sm:px-6">
          İlk kurulum hesabı ({DEFAULT_ADMIN.email}) hâlâ duruyor. Kendi hesabınızı ekledikten sonra bu hesabı silin ya da
          şifresini değiştirin.
        </div>
      )}

      {(isSuper(me) || givable.length > 0) && (
        <PanelButtons
          initial={box ? "new" : null}
          panels={[
            {
              key: "new",
              label: "Yönetici ekle",
              icon: <UserPlus className="size-4" />,
              primary: true,
              content: (
              <ActionForm action={createUser}>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Ad soyad">
                    <input name="name" required className={inputClass} />
                  </Field>
                  <Field label="E-posta">
                    <input name="email" type="email" required className={inputClass} />
                  </Field>
                  <Field label="Şifre" hint="En az 8 karakter.">
                    <input name="password" type="password" required minLength={8} autoComplete="new-password" className={inputClass} />
                  </Field>
                </div>
                {rights()}
                <SubmitButton className="mt-4">
                  <UserPlus className="size-4" /> Yöneticiyi ekle
                </SubmitButton>
              </ActionForm>
              ),
            },
          ]}
        />
      )}

      <Card padded={false}>
        <SearchBox defaultValue={q} placeholder="Ad veya e-posta ile ara" />
        {users.length === 0 && <p className="px-6 py-8 text-center text-sm text-muted">Sonuç yok.</p>}
        <ul className="divide-y divide-line">
          {users.map((user) => (
            <li key={user.id} className="px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-sm font-black text-white">
                    {user.name
                      .split(" ")
                      .map((part) => part[0])
                      .slice(0, 2)
                      .join("")
                      .toLocaleUpperCase("tr")}
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 font-bold text-ink">
                      {user.name}
                      {user.id === me.id && <Badge tone="navy">Siz</Badge>}
                      {roleOf(user) === "SUPERADMIN" && <Badge tone="green">Süper admin</Badge>}
                    </p>
                    {roleOf(user) === "ADMIN" && (
                      <p className="text-xs font-semibold text-muted">
                        {user.departmentIds.map(boxName).filter(Boolean).join(" · ") || "Bölüm yok"}
                      </p>
                    )}
                    <p className="wrap-break-word text-sm text-muted">
                      {user.email} · eklendi {formatDateTime(user.createdAt)}
                    </p>
                  </div>
                </div>
                <ActionForm action={deleteUser}>
                  <input type="hidden" name="id" value={user.id} />
                  <SubmitButton
                    tone="danger"
                    size="sm"
                    confirm={
                      user.id === me.id
                        ? "Kendi hesabınızı silmek üzeresiniz; oturumunuz kapanacak. Emin misiniz?"
                        : `${user.name} yönetici olarak kaldırılsın mı?`
                    }
                  >
                    <Trash2 className="size-4" />
                    {roleOf(user) === "SUPERADMIN" && superadmins <= 1 ? "Son süper admin" : "Kaldır"}
                  </SubmitButton>
                </ActionForm>
              </div>
              <details className="mt-2 sm:ml-13">
                <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-bold text-brand hover:underline">
                  <Pencil className="size-3.5" /> Düzenle
                </summary>
                <ActionForm action={updateUser} className="mt-4">
                  <input type="hidden" name="id" value={user.id} />
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Ad soyad">
                      <input name="name" required defaultValue={user.name} className={inputClass} />
                    </Field>
                    <Field label="E-posta">
                      <input
                        name="email"
                        type="email"
                        required
                        defaultValue={user.email}
                        readOnly={user.id !== me.id && !isSuper(me)}
                        className={`${inputClass} read-only:bg-surface read-only:text-muted`}
                      />
                    </Field>
                    {(user.id === me.id || isSuper(me)) && (
                      <Field label="Yeni şifre" hint="Değiştirmeyecekseniz boş bırakın (en az 8 karakter).">
                        <input name="password" type="password" autoComplete="new-password" className={inputClass} />
                      </Field>
                    )}
                  </div>
                  {(user.id !== me.id || isSuper(me)) && rights(user)}
                  <SubmitButton tone="navy" className="mt-4">
                    Kaydet
                  </SubmitButton>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-6 py-3 text-sm">
            <span className="text-muted">
              Sayfa {page} / {pages} · {found.length} kişi
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Link href={pageLink(page - 1)} className={buttonClass("outline", "sm")}>
                  <ChevronLeft className="size-4" /> Önceki
                </Link>
              )}
              {page < pages && (
                <Link href={pageLink(page + 1)} className={buttonClass("outline", "sm")}>
                  Sonraki <ChevronRight className="size-4" />
                </Link>
              )}
            </div>
          </div>
        )}
      </Card>

    </>
  );
}
