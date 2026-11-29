import sharp from "sharp";
import { adminOrNull } from "@/lib/admin";
import { saveUpload } from "@/lib/uploads";

// POST /admin/upload (multipart, field "file"): stores a photo, logo, PDF or Word document and answers with
// its address on the server's disk ({ url: "/uploads/images/<name>.webp" }, lib/uploads.ts). Videos go
// to /admin/upload/video in pieces. Photos are turned upright, shrunk to at most 1600 px
// and saved as WebP; ?as=png keeps a PNG (certificate logos: the certificate renderer reads
// PNG and JPEG only). SVG is not accepted, since it can carry script.

// Under the 10 MB that Next buffers for requests passing proxy.ts (with room for the form).
const MAX_BYTES = 9 * 1024 * 1024;
const IMAGES = ["image/png", "image/jpeg", "image/webp"];

export async function POST(request: Request) {
  if (!(await adminOrNull())) return new Response("Oturum gerekli.", { status: 401 });
  // Only from this site's own pages.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return new Response("Geçersiz istek.", { status: 403 });

  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return new Response("Dosya seçilmedi.", { status: 400 });
  if (file.size > MAX_BYTES) return new Response("Fotoğraf 9 MB’tan büyük olamaz.", { status: 413 });

  const bytes = Buffer.from(await file.arrayBuffer());
  let data: Buffer;
  let extension: string;
  if (IMAGES.includes(file.type)) {
    const query = new URL(request.url).searchParams;
    const png = query.get("as") === "png";
    // Album photos are looked at full screen, so they keep more pixels (?size=large).
    const size = query.get("size") === "large" ? 2560 : 1600;
    try {
      const image = sharp(bytes).rotate().resize({ width: size, height: size, fit: "inside", withoutEnlargement: true });
      data = png ? await image.png().toBuffer() : await image.webp({ quality: 86 }).toBuffer();
    } catch {
      return new Response("Görsel okunamadı.", { status: 400 });
    }
    extension = png ? "png" : "webp";
  } else if (file.type === "application/pdf" && bytes.subarray(0, 5).toString() === "%PDF-") {
    data = bytes;
    extension = "pdf";
  } else if (/\.docx$/i.test(file.name) && bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
    // .docx is a zip archive; .doc an OLE compound file. Both are only ever downloaded.
    data = bytes;
    extension = "docx";
  } else if (/\.doc$/i.test(file.name) && bytes.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]))) {
    data = bytes;
    extension = "doc";
  } else {
    return new Response("Yalnızca PNG, JPEG, WebP, PDF veya Word (DOC, DOCX) yüklenebilir.", { status: 415 });
  }

  const url = await saveUpload(["pdf", "doc", "docx"].includes(extension) ? "files" : "images", extension, data);
  return Response.json({ url });
}
