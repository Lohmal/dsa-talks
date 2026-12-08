import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { SESSION_SECONDS } from "@/auth.config";
import { db } from "./db";
import { passwordStamp } from "./sessionStamp";
import { ensureDefaults } from "./bootstrap";
import { roleOf, type Viewer } from "./access";

export type Admin = Viewer & { name: string; email: string };

// The signed-in admin with their role and boxes, checked against the database so a removed
// admin, a box taken away, or a session opened before the password was changed, loses access
// immediately. A session also ends 12 hours after signing in, however active it is. cache():
// layout and page share one lookup per request.
const currentAdmin = cache(async (): Promise<Admin | null> => {
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !session.stamp || !session.signedInAt) return null;
  if (Date.now() - session.signedInAt > SESSION_SECONDS * 1000) return null;
  await ensureDefaults(); // gives the admins from before roles their role
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, passwordHash: true, role: true, departmentIds: true },
  });
  if (!user || passwordStamp(user.passwordHash) !== session.stamp) return null;
  return { id: user.id, name: user.name, email: user.email, role: roleOf(user), departmentIds: user.departmentIds };
});

// Every admin page, server action and download calls this.
export async function requireAdmin() {
  const user = await currentAdmin();
  if (!user) redirect("/admin/login");
  return user;
}

// For route handlers, where a redirect is not the right answer.
export const adminOrNull = currentAdmin;
