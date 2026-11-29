import "server-only";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { UPLOAD_DIR } from "./uploads";

// The photos that came with the site (committee members and speakers, seed/people) are served
// from the uploads folder like every uploaded file: on start-up each one is copied to
// uploads/images/people-<name> unless it is already there, and the old /images/people/<name>
// addresses saved in the years' content are changed to the new ones. The copies in seed/ stay
// in git so a new server gets them too; next.config.ts redirects the old addresses.
export const SEED_DIR = join(process.cwd(), "seed", "people");

export const seedPhotoUrl = (name: string) => `/uploads/images/people-${name}`;
const OLD = /\/images\/people\/([a-z0-9-]+\.(?:webp|png|jpg))/g;
export const swapSeedPaths = (text: string) => text.replace(OLD, (_, name: string) => seedPhotoUrl(name));

export async function copySeedPhotos(seed = SEED_DIR, dir = UPLOAD_DIR) {
  const names = (await readdir(seed).catch(() => [])).filter((name) => /^[a-z0-9-]+\.(webp|png|jpg)$/.test(name));
  await mkdir(join(dir, "images"), { recursive: true });
  let copied = 0;
  for (const name of names) {
    const target = join(dir, "images", `people-${name}`);
    if (await stat(target).catch(() => null)) continue; // never overwrite: the folder is the live copy
    await copyFile(join(seed, name), target);
    copied++;
  }
  return copied;
}

type Store = {
  editions(): Promise<{ id: string; content: unknown }[]>;
  updateEdition(id: string, content: unknown): Promise<void>;
};

// The saved content of every year with the new photo addresses.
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
