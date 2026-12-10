import { randomUUID, createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

// A fully anonymous survey knows its answerers only by a random id kept in a cookie of their
// browser: one answer per device. shortcut: a private window or cleared cookies give a second
// answer; there is nothing stronger to tie an answer to without asking who it is.
const COOKIE = "survey-device";

// What a fully anonymous response keeps in place of an e-mail: this device in this year, keyed so
// the id in the cookie cannot be matched to the answer.
const deviceKey = (editionId: string, device: string) =>
  `device:${createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${editionId}:${device}`).digest("hex")}`;

export const scopeOf = (sessionId: string | null) => (sessionId ? `session:${sessionId}` : "event");

// This browser's key for a year, giving it a device id first if it has none (server actions only).
export async function claimDeviceKey(editionId: string) {
  const store = await cookies();
  let device = store.get(COOKIE)?.value;
  if (!device || !/^[0-9a-f-]{36}$/.test(device)) {
    device = randomUUID();
    store.set(COOKIE, device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 400, path: "/" });
  }
  return deviceKey(editionId, device);
}

// Whether this browser has already answered the year (or the speaker window).
export async function answeredOnDevice(editionId: string, sessionId: string | null) {
  const device = (await cookies()).get(COOKIE)?.value;
  if (!device) return false;
  const email = deviceKey(editionId, device);
  return !!(await db.response.findUnique({ where: { editionId_email_scope: { editionId, email, scope: scopeOf(sessionId) } }, select: { id: true } }));
}
