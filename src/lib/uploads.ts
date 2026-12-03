import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

// Files uploaded in the admin panel (photos, logos, PDFs, videos) live on the server's disk,
// in UPLOAD_DIR (default: the "uploads" folder of the project, outside git), and are served
// at /uploads/<folder>/<name> (app/uploads/[...path]/route.ts). Names are random and never
// reused, so a file never changes. Back this folder up together with the database.
export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR || join(process.cwd(), "uploads"));

export const FOLDERS = ["images", "files", "videos"] as const;
export type Folder = (typeof FOLDERS)[number];

export const CONTENT_TYPES: Record<string, string> = {
  webp: "image/webp",
  png: "image/png",
  jpg: "image/jpeg",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

export const newUploadName = (extension: string) => `${randomBytes(16).toString("hex")}.${extension}`;

// The file behind an /uploads/<folder>/<name> address, or null if the address is not one of ours.
export function uploadFile(url: string): string | null {
  // Random upload names, or <group>-<name> for the files that came with the site (seedUploads.ts).
  const match = url.match(/^\/uploads\/(images|files|videos)\/((?:[0-9a-f]{32}|(?:people|speakers|poster)-[a-z0-9-]{1,80})\.([a-z0-9]{2,4}))$/);
  if (!match || !CONTENT_TYPES[match[3]]) return null;
  const file = resolve(UPLOAD_DIR, match[1], match[2]);
  return file.startsWith(UPLOAD_DIR + sep) ? file : null;
}

// Files uploaded in the panel that nothing uses: not in the saved text of any year (content,
// certificate logo) and older than a day, so a file uploaded but not saved yet is kept. Only
// random upload names are removed; the files that came with the site (people-, speakers-,
// poster-) never are. Returns the removed addresses.
export async function removeUnusedUploads(savedText: string, dir = UPLOAD_DIR, now = Date.now()) {
  const used = new Set(savedText.match(/\/uploads\/(?:images|files|videos)\/[0-9a-f]{32}\.[a-z0-9]{2,4}/g) ?? []);
  const removed: string[] = [];
  for (const folder of FOLDERS) {
    for (const name of await readdir(join(dir, folder)).catch(() => [])) {
      const url = `/uploads/${folder}/${name}`;
      if (!/^[0-9a-f]{32}\.[a-z0-9]{2,4}$/.test(name) || used.has(url)) continue;
      const info = await stat(join(dir, folder, name)).catch(() => null);
      if (!info?.isFile() || now - info.mtimeMs < 24 * 60 * 60 * 1000) continue;
      await rm(join(dir, folder, name), { force: true });
      removed.push(url);
    }
  }
  return removed;
}

export async function saveUpload(folder: Folder, extension: string, data: Uint8Array) {
  const name = newUploadName(extension);
  await mkdir(join(UPLOAD_DIR, folder), { recursive: true });
  await writeFile(join(UPLOAD_DIR, folder, name), data, { flag: "wx" });
  return `/uploads/${folder}/${name}`;
}
