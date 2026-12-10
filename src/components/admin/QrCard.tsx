"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, ImageDown } from "lucide-react";
import { splitName } from "@/lib/eventName";
import { Card, buttonClass, inputClass } from "./ui";

const NAVY = "#13224b";
const RED = "#d7182a";

function download(dataUrl: string, fileName: string) {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = fileName;
  link.click();
}

type Title = { tr: string; en: string };

// The size, at most `size`, at which `text` fits in `max` pixels: long names shrink instead of
// running off the poster.
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, size: number, font: string, max: number) {
  ctx.font = `${weight} ${size}px ${font}`;
  const fitted = Math.min(size, Math.floor((size * max) / ctx.measureText(text).width));
  ctx.font = `${weight} ${fitted}px ${font}`;
}

// A print-ready poster: wordmark, the survey's title, the QR code and the address underneath.
// lines: whether the "scan for your certificate" line and the address go under the code; without
// them the poster ends below the code.
async function posterPng(url: string, name: string, title: Title, lines: { scan: boolean; address: boolean }) {
  const width = 1200;
  const height = lines.scan || lines.address ? 1500 : 1300;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 0, width, 24);
  ctx.fillStyle = NAVY;
  ctx.fillRect(0, height - 24, width, 24);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  // The event name as on the site (lib/eventName.ts).
  const [head, tail] = splitName(name);
  fitFont(ctx, head + tail, 900, 96, font, width - 120);
  const headWidth = ctx.measureText(head).width;
  const left = (width - headWidth - ctx.measureText(tail).width) / 2;
  ctx.textAlign = "left";
  ctx.fillStyle = RED;
  ctx.fillText(head, left, 190);
  ctx.fillStyle = NAVY;
  ctx.fillText(tail, left + headWidth, 190);

  ctx.textAlign = "center";
  ctx.fillStyle = NAVY;
  fitFont(ctx, title.tr, 800, 52, font, width - 120);
  ctx.fillText(title.tr, width / 2, 290);
  ctx.fillStyle = "#5b6478";
  fitFont(ctx, title.en, 500, 34, font, width - 120);
  ctx.fillText(title.en, width / 2, 345);

  const qr = document.createElement("canvas");
  await QRCode.toCanvas(qr, url, { width: 820, margin: 1, errorCorrectionLevel: "M", color: { dark: NAVY, light: "#ffffff" } });
  ctx.drawImage(qr, (width - 820) / 2, 400);

  // With one line left it takes the first line's place.
  if (lines.scan) {
    ctx.fillStyle = NAVY;
    ctx.font = `600 34px ${font}`;
    ctx.fillText("Sertifikanız için QR kodu okutun · Scan for your certificate", width / 2, 1300);
  }
  if (lines.address) {
    ctx.fillStyle = "#5b6478";
    const address = url.replace(/^https?:\/\//, "");
    fitFont(ctx, address, 500, 30, font, width - 120);
    ctx.fillText(address, width / 2, lines.scan ? 1360 : 1300);
  }

  return canvas.toDataURL("image/png");
}

export default function QrCard({ url, name, title, fileName }: { url: string; name: string; title: Title; fileName: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [lines, setLines] = useState({ scan: true, address: true });

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(url, { width: 1024, margin: 2, errorCorrectionLevel: "M", color: { dark: NAVY, light: "#ffffff" } }).then(
      (data) => {
        if (!cancelled) setPreview(data);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <Card>
        <div className="aspect-square overflow-hidden rounded-xl bg-white ring-1 ring-line">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element -- data URL generated in the browser
            <img src={preview} alt="Anket sayfasının QR kodu" className="size-full" />
          )}
        </div>
      </Card>

      <Card title="Paylaş ve indir">
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-muted">Anket adresi</span>
          <div className="mt-1.5 flex gap-2">
            <input readOnly value={url} className={`${inputClass} font-mono`} onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(url);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className={buttonClass("outline")}
            >
              {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
              {copied ? "Kopyalandı" : "Kopyala"}
            </button>
          </div>
        </label>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={!preview}
            onClick={() => preview && download(preview, `${fileName}-anket-qr.png`)}
            className={buttonClass("primary")}
          >
            <Download className="size-4" /> Sadece QR (PNG)
          </button>
          <button
            type="button"
            onClick={async () => download(await posterPng(url, name, title, lines), `${fileName}-anket-afis.png`)}
            className={buttonClass("navy")}
          >
            <ImageDown className="size-4" /> Başlıklı afiş (PNG)
          </button>
        </div>
        <fieldset className="mt-4 space-y-2">
          <legend className="text-xs font-bold uppercase tracking-wider text-muted">Afişte QR’ın altında</legend>
          {(
            [
              ["scan", "“Sertifikanız için QR kodu okutun · Scan for your certificate” yazısı"],
              ["address", "Anket adresi"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={lines[key]}
                onChange={(e) => setLines({ ...lines, [key]: e.currentTarget.checked })}
                className="size-4 accent-brand"
              />
              {label}
            </label>
          ))}
        </fieldset>
        <p className="mt-4 text-sm text-muted">
          QR kod yukarıdaki adrese gider. Adres <code className="font-mono">.env</code> dosyasındaki{" "}
          <code className="font-mono">NEXT_PUBLIC_SITE_URL</code> değeridir; değiştirirseniz siteyi yeniden derleyin.
        </p>
      </Card>
    </div>
  );
}
