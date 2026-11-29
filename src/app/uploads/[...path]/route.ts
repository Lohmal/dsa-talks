import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { CONTENT_TYPES, uploadFile } from "@/lib/uploads";

// GET /uploads/<folder>/<name>: a file uploaded in the admin panel, from the server's disk.
// Byte ranges are answered so videos can be scrubbed and start quickly (Safari requires them).
// Names never change, so browsers may keep files for a year; the sandbox stops an uploaded
// file from ever running script on this site.
export async function GET(request: Request, { params }: RouteContext<"/uploads/[...path]">) {
  const url = `/uploads/${(await params).path.join("/")}`;
  const file = uploadFile(url);
  const info = file ? await stat(file).catch(() => null) : null;
  if (!file || !info?.isFile()) return new Response("Not found", { status: 404 });

  const extension = url.slice(url.lastIndexOf(".") + 1);
  // Word documents are always downloaded, never opened in the browser.
  const download = new URL(request.url).searchParams.has("download") || extension === "doc" || extension === "docx";
  const headers: Record<string, string> = {
    "Content-Type": CONTENT_TYPES[extension],
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    // Browsers refuse to show a PDF in a sandboxed page, and their PDF viewers keep a PDF's own
    // scripts away from this site anyway; everything else is sandboxed.
    ...(extension !== "pdf" && {
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    }),
    "X-Content-Type-Options": "nosniff",
    ...(download && { "Content-Disposition": `attachment; filename="${url.split("/").pop()}"` }),
  };

  const range = request.headers.get("range")?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    // "bytes=a-b", "bytes=a-" or the last n bytes "bytes=-n"
    const start = range[1] ? Number(range[1]) : Math.max(0, info.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    }
    return new Response(Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${info.size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, {
    headers: { ...headers, "Content-Length": String(info.size) },
  });
}
