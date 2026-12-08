import { Pencil, Trash2, UserPlus } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { DEFAULT_ADMIN } from "@/lib/bootstrap";
import { formatDateTime } from "@/lib/time";
import { canManageUser, isSuper, roleOf } from "@/lib/access";
import { listDepartments } from "@/lib/editions";
import { Badge, Card, Field, PageHeader, inputClass } from "@/components/admin/ui";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { createUser, deleteUser, updateUser } from "@/app/(event)/admin/actions";

export const metadata = { title: "Yöneticiler" };

// Superadmins see and manage everyone; an admin sees themselves and the admins whose boxes all
// lie within their own (src/lib/access.ts canManageUser).
export default async function UsersPage() {
  const me = await requireAdmin();
  const [everyone, departments] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, email: true, createdAt: true, role: true, departmentIds: true },
    }),
    listDepartments(),
  ]);
  const users = everyone.filter((user) => user.id === me.id || canManageUser(me, user));
  const superadmins = everyone.filter((user) => roleOf(user) === "SUPERADMIN").length;
  // The boxes this admin may hand out: their own, or every box but the samples for superadmins.
  const givable = departments.filter((box) => box.kind !== "SAMPLES" && (isSuper(me) || me.departmentIds.includes(box.id)));
  const boxName = (id: string) => departments.find((box) => box.id === id)?.name;

  // For an admin the boxes they may see; for a superadmin the boxes their lists show (they still
  // manage everything). A superadmin chooses theirs here too, but never changes their own role.
  const rights = (user?: (typeof users)[number]) => {
    const superTarget = user !== undefined && roleOf(user) === "SUPERADMIN";
    const boxes = superTarget ? departments : givable;
    return (
      <div className="mt-4 grid gap-4 sm:grid-cols-[auto_1fr]">
        {isSuper(me) && user?.id !== me.id && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-bold text-ink">Yetki</legend>
            {[
              { value: "ADMIN", label: "Admin", hint: "Yalnızca seçilen bölümler" },
              { value: "SUPERADMIN", label: "Süper admin", hint: "Her şeyi görür ve yönetir" },
            ].map((option) => (
              <label key={option.value} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  defaultChecked={(user ? roleOf(user) : "ADMIN") === option.value}
                  className="size-4 accent-brand"
                />
                <span>
                  {option.label} <span className="block text-xs font-medium text-muted">{option.hint}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-bold text-ink">
            {superTarget ? (user.id === me.id ? "Görmek istediğim bölümler" : "Görmek istediği bölümler") : "Bölümler"}
          </legend>
          {superTarget && (
            <p className="mb-2 text-xs text-muted">
              Seçilmeyen bölümler menüde ve listelerde görünmez; yetki değişmez. Hiçbiri seçilmezse hepsi görünür.
            </p>
          )}
          {boxes.length === 0 ? (
            <p className="text-sm text-muted">Henüz bölüm yok; Bölümler sayfasından ekleyin.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {boxes.map((box) => (
                <label key={box.id} className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-ink ring-1 ring-line">
                  <input
                    type="checkbox"
                    name="departmentIds"
                    value={box.id}
                    defaultChecked={user?.departmentIds.includes(box.id)}
                    className="size-4 accent-brand"
                  />
                  {box.name}
                  <span className="ml-auto text-xs font-medium text-muted">{box.kind === "EVENTS" ? "Etkinlikler" : box.kind === "SAMPLES" ? "Örnekler" : "Ders anketleri"}</span>
                </label>
              ))}
            </div>
          )}
        </fieldset>
      </div>
    );
  };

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

      <Card padded={false}>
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
      </Card>

      {(isSuper(me) || givable.length > 0) && (
        <Card title="Yönetici ekle" actions={<UserPlus className="size-5 text-brand" />}>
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
        </Card>
      )}
    </>
  );
}
