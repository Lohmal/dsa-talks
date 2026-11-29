import "server-only";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { UPLOAD_DIR } from "./uploads";

// One-time move of the files uploaded before uploads went to disk: each Asset in the database
// becomes uploads/<folder>/<id>00000000.<ext>, the /media/<id> addresses saved in the years'
// content and certificate logos are changed to the new ones, and only then are the moved
// Assets deleted. Runs on start-up (bootstrap.ts) and is safe to run again after a crash:
// files already written are kept, addresses already changed are left alone.
const KINDS: Record<string, { folder: "images" | "files"; extension: string }> = {
  "image/webp": { folder: "images", extension: "webp" },
  "image/png": { folder: "images", extension: "png" },
  "image/jpeg": { folder: "images", extension: "jpg" },
  "application/pdf": { folder: "files", extension: "pdf" },
};

// The disk name of a moved asset: its id, padded to the 32 characters of upload names.
export const movedName = (id: string, extension: string) => `${id}00000000.${extension}`;
export const MOVED_EXTENSIONS = Object.values(KINDS).map(({ folder, extension }) => ({ folder, extension }));

type Store = {
  assetIds(): Promise<string[]>;
  asset(id: string): Promise<{ contentType: string; data: Uint8Array } | null>;
  editions(): Promise<{ id: string; content: unknown; certificateLogo: string | null }[]>;
  updateEdition(id: string, data: { content?: unknown; certificateLogo?: string | null }): Promise<void>;
  deleteAssets(ids: string[]): Promise<void>;
};

export async function moveAssetsToDisk(store: Store, dir = UPLOAD_DIR) {
  const ids = await store.assetIds();
  if (!ids.length) return 0;

  const moved = new Map<string, string>();
  for (const id of ids) {
    const asset = await store.asset(id);
    const kind = asset && KINDS[asset.contentType];
    if (!asset || !kind) continue; // unknown type: stays in the database, /media/<id> still serves it
    const name = movedName(id, kind.extension);
    const file = join(dir, kind.folder, name);
    const existing = await stat(file).catch(() => null);
    if (existing?.size !== asset.data.length) {
      await mkdir(join(dir, kind.folder), { recursive: true });
      await writeFile(file, asset.data);
    }
    moved.set(id, `/uploads/${kind.folder}/${name}`);
  }

  const swap = (text: string) => text.replace(/\/media\/([a-f0-9]{24})/g, (whole, id: string) => moved.get(id) ?? whole);
  for (const edition of await store.editions()) {
    const content = edition.content == null ? null : JSON.stringify(edition.content);
    const newContent = content && swap(content);
    const newLogo = edition.certificateLogo && swap(edition.certificateLogo);
    if (newContent !== content || newLogo !== edition.certificateLogo) {
      await store.updateEdition(edition.id, {
        ...(newContent !== content && { content: JSON.parse(newContent!) }),
        ...(newLogo !== edition.certificateLogo && { certificateLogo: newLogo }),
      });
    }
  }

  await store.deleteAssets([...moved.keys()]);
  return moved.size;
}
