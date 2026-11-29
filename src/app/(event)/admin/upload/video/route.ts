import { open, mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { adminOrNull } from "@/lib/admin";
import { UPLOAD_DIR, newUploadName } from "@/lib/uploads";
import { CHUNK_BYTES, MAX_VIDEO_BYTES, VIDEO_EXTENSIONS } from "@/lib/uploadLimits";

// POST /admin/upload/video?id=<32 hex>&index=<n>&total=<n>&ext=mp4 with one piece of the file as
// the body (CHUNK_BYTES, the last one smaller). The pieces must come in order; they are added
// to uploads/tmp/<id>.part, and after the last one the file is checked and moved to
// uploads/videos/<random>.<ext>, answering { url }. Unfinished uploads are removed after a day.
const TMP = join(UPLOAD_DIR, "tmp");
const DAY = 24 * 60 * 60 * 1000;

const fail = (message: string, status = 400) => new Response(message, { status });

// mp4, m4v and mov start with an "ftyp" box at byte 4; webm with the EBML header.
function looksLikeVideo(head: Buffer, extension: string) {
  if (extension === "webm") return head.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  return head.subarray(4, 8).toString("latin1") === "ftyp";
}

async function removeStale() {
  const now = Date.now();
  for (const name of await readdir(TMP).catch(() => [])) {
    const file = join(TMP, name);
    const info = await stat(file).catch(() => null);
    if (info && now - info.mtimeMs > DAY) await rm(file, { force: true });
  }
}

export async function POST(request: Request) {
  if (!(await adminOrNull())) return fail("Oturum gerekli.", 401);
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return fail("Geçersiz istek.", 403);

  const query = new URL(request.url).searchParams;
  const id = query.get("id") ?? "";
  const index = Number(query.get("index"));
  const total = Number(query.get("total"));
  const extension = (query.get("ext") ?? "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(id) || !Number.isInteger(index) || !Number.isInteger(total) || index < 0 || index >= total) {
    return fail("Geçersiz istek.");
  }
  if (!(VIDEO_EXTENSIONS as readonly string[]).includes(extension)) return fail("Yalnızca MP4, MOV veya WebM yüklenebilir.", 415);
  if (total * CHUNK_BYTES > MAX_VIDEO_BYTES + CHUNK_BYTES) return fail("Video 4 GB’tan büyük olamaz.", 413);

  const body = Buffer.from(await request.arrayBuffer());
  const last = index === total - 1;
  if (body.length === 0 || body.length > CHUNK_BYTES || (!last && body.length !== CHUNK_BYTES)) return fail("Parça boyutu geçersiz.");

  await mkdir(TMP, { recursive: true });
  const part = join(TMP, `${id}.part`);
  if (index === 0) {
    await removeStale();
    if (!looksLikeVideo(body, extension)) return fail("Dosya bir video gibi görünmüyor.", 415);
    await rm(part, { force: true });
  }
  // Pieces in order only: the file so far must hold exactly the earlier pieces.
  const size = (await stat(part).catch(() => null))?.size ?? 0;
  if (size !== index * CHUNK_BYTES) return fail("Parçalar sırayla gelmedi; yüklemeyi yeniden başlatın.", 409);

  const handle = await open(part, "a");
  try {
    await handle.write(body);
  } finally {
    await handle.close();
  }
  if (!last) return Response.json({ received: index + 1 });

  const name = newUploadName(extension);
  await mkdir(join(UPLOAD_DIR, "videos"), { recursive: true });
  await rename(part, join(UPLOAD_DIR, "videos", name));
  return Response.json({ url: `/uploads/videos/${name}` });
}
