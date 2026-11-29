import { stat } from "node:fs/promises";
import { join } from "node:path";
import { readAsset } from "@/lib/assets";
import { MOVED_EXTENSIONS, movedName } from "@/lib/moveAssets";
import { UPLOAD_DIR } from "@/lib/uploads";

// GET /media/<id>: a file uploaded in the admin panel before uploads went to disk. Once it has
// been moved (lib/moveAssets.ts) the old address sends the browser to the new one; until then
// it is served from the database. The sandbox stops an uploaded file from ever running script.
export async function GET(_: Request, { params }: RouteContext<"/media/[id]">) {
  const id = (await params).id;
  const asset = await readAsset(id);
  if (!asset) {
    if (/^[a-f0-9]{24}$/.test(id)) {
      for (const { folder, extension } of MOVED_EXTENSIONS) {
        const name = movedName(id, extension);
        if (await stat(join(UPLOAD_DIR, folder, name)).catch(() => null)) {
          return new Response(null, { status: 308, headers: { Location: `/uploads/${folder}/${name}` } });
        }
      }
    }
    return new Response("Not found", { status: 404 });
  }
  return new Response(Buffer.from(asset.data), {
    headers: {
      "Content-Type": asset.contentType,
      "Content-Length": String(asset.size),
      "Content-Disposition": `inline; filename="${encodeURIComponent(asset.name)}"`,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
