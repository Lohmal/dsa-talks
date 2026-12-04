import { emphasisParts } from "@/lib/emphasis";
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { localize } from "@/lib/bilingual";
import { eventContent, findEdition } from "@/lib/editions";
import { splitName } from "@/lib/eventName";
import type { Messages } from "@/i18n/LanguageProvider";

// Link preview for WhatsApp, LinkedIn, X…: the poster's red band in 1200×630, with the name,
// slogan, date and venue of an event year (its current year without one). Served at
// <event page>/og and linked from every page of the event (eventMetadata in lib/eventPages.ts),
// so its sub-pages (committees, album, earlier years) show it too.

const size = { width: 1200, height: 630 };

const fonts = join(process.cwd(), "src/assets/fonts");

export async function eventPreviewImage(slug: string, year?: string) {
  const valid = year === undefined || /^\d{4}$/.test(year);
  const edition = valid ? await findEdition(slug, year === undefined ? undefined : Number(year)) : null;
  if (!edition || edition.event.template !== "EVENT" || edition.event.surveyOnly) return new Response("Not found", { status: 404 });
  const m = localize<Messages>(eventContent(edition).messages, "en");
  const name = m.meta.name;
  // Two colours as on the poster (lib/eventName.ts).
  const [head, tail] = splitName(name);
  const [black, bold, medium] = await Promise.all(
    ["Poppins-Black.ttf", "Poppins-Bold.ttf", "Poppins-Medium.ttf"].map((file) => readFile(join(fonts, file))),
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "white",
          fontFamily: "Poppins",
          background: "linear-gradient(115deg, #e41f35 0%, #d7182a 45%, #ab1022 100%)",
          position: "relative",
        }}
      >
        {/* Rings, as on the poster */}
        {[180, 290, 400].map((r) => (
          <div
            key={r}
            style={{
              position: "absolute",
              left: 1010 - r,
              top: 260 - r,
              width: r * 2,
              height: r * 2,
              borderRadius: r,
              border: "2px solid rgba(255,255,255,0.13)",
            }}
          />
        ))}

        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 24, fontWeight: 700, letterSpacing: 6 }}>
          <div style={{ width: 48, height: 4, background: "white" }} />
          DATA SCIENCE AND ANALYTICS
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 190, fontWeight: 900, lineHeight: 0.9, letterSpacing: -10 }}>
            <span>{head}</span>
            <span style={{ color: "#13224b", whiteSpace: "pre" }}>{tail}</span>
          </div>
          <div style={{ width: 170, height: 12, borderRadius: 6, background: "#13224b", marginTop: 34 }} />
          <div style={{ display: "flex", alignItems: "center", fontSize: 50, fontWeight: 700, marginTop: 30 }}>
            {emphasisParts(`${m.hero.line1} ${m.hero.line2}${m.hero.highlight ? ` *${m.hero.highlight}*` : ""}`).map((part, index) =>
              part.boxed ? (
                <span key={index} style={{ margin: "0 12px", padding: "0 18px 6px", borderRadius: 18, background: "#13224b" }}>
                  {part.text.trim()}
                </span>
              ) : (
                <span key={index} style={{ whiteSpace: "pre" }}>
                  {part.text}
                </span>
              ),
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 56, fontSize: 28, fontWeight: 500 }}>
          <span>{m.meta.dateRange}</span>
          <span style={{ opacity: 0.85 }}>{m.meta.address}</span>
        </div>
      </div>
    ),
    {
      ...size,
      // The texts can change in the admin panel, so the image is not kept for long.
      headers: { "Cache-Control": "public, max-age=3600" },
      fonts: [
        { name: "Poppins", data: black, weight: 900, style: "normal" },
        { name: "Poppins", data: bold, weight: 700, style: "normal" },
        { name: "Poppins", data: medium, weight: 500, style: "normal" },
      ],
    },
  );
}
