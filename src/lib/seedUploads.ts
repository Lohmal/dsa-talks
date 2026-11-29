import "server-only";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { UPLOAD_DIR } from "./uploads";

// The files that came with the site (committee and speaker photos, the CONFDSA poster) are
// served from the uploads folder like every uploaded file: on start-up each seed/<group>/<name>
// is copied to uploads/images/<group>-<name> (PDFs to uploads/files/) unless it is already
// there, and the old addresses saved in the years' content are changed to the new ones. The
// copies in seed/ stay in git so a new server gets them too; next.config.ts redirects the old
// addresses.
export const SEED_ROOT = join(process.cwd(), "seed");
export const SEED_GROUPS = ["people", "speakers", "poster"] as const;

// Where each group used to be under public/.
export const OLD_PREFIXES: { prefix: string; group: (typeof SEED_GROUPS)[number] }[] = [
  { prefix: "/images/people/", group: "people" },
  { prefix: "/images/speakers/", group: "speakers" },
  { prefix: "/images/poster/", group: "poster" },
  { prefix: "/files/", group: "poster" },
];

const NAME = /^[a-z0-9-]+\.(webp|png|jpg|pdf)$/;
const folderOf = (name: string) => (name.endsWith(".pdf") ? "files" : "images");
export const seedUrl = (group: string, name: string) => `/uploads/${folderOf(name)}/${group}-${name}`;

export function swapSeedPaths(text: string) {
  return OLD_PREFIXES.reduce(
    (result, { prefix, group }) =>
      result.replace(new RegExp(`${prefix.replaceAll("/", "\\/")}([a-z0-9-]+\\.(?:webp|png|jpg|pdf))`, "g"), (_, name: string) =>
        seedUrl(group, name),
      ),
    text,
  );
}

export async function copySeedFiles(root = SEED_ROOT, dir = UPLOAD_DIR) {
  let copied = 0;
  for (const group of SEED_GROUPS) {
    for (const name of (await readdir(join(root, group)).catch(() => [])).filter((name) => NAME.test(name))) {
      const folder = join(dir, folderOf(name));
      const target = join(folder, `${group}-${name}`);
      if (await stat(target).catch(() => null)) continue; // never overwrite: the folder is the live copy
      await mkdir(folder, { recursive: true });
      await copyFile(join(root, group, name), target);
      copied++;
    }
  }
  return copied;
}

type Store = {
  editions(): Promise<{ id: string; content: unknown }[]>;
  updateEdition(id: string, content: unknown): Promise<void>;
};

// The saved content of every year with the new file addresses.
export async function updateSeedPaths(store: Store) {
  let updated = 0;
  for (const edition of await store.editions()) {
    if (edition.content == null) continue;
    const before = JSON.stringify(edition.content);
    const after = swapSeedPaths(before);
    if (after !== before) {
      await store.updateEdition(edition.id, JSON.parse(after));
      updated++;
    }
  }
  return updated;
}
