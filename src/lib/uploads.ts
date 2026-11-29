import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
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

export async function saveUpload(folder: Folder, extension: string, data: Uint8Array) {
  const name = newUploadName(extension);
  await mkdir(join(UPLOAD_DIR, folder), { recursive: true });
  await writeFile(join(UPLOAD_DIR, folder, name), data, { flag: "wx" });
  return `/uploads/${folder}/${name}`;
}
