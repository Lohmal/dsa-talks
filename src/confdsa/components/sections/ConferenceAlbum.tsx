"use client";

import AlbumView from "@/components/AlbumView";
import { useLanguage } from "@/confdsa/i18n/LanguageProvider";

// The album of the shown year, below the page header like every CONFDSA page.
export default function ConferenceAlbum() {
  const { m, locale, album } = useLanguage();
  const intro = album.intro?.[locale] || album.intro?.[locale === "tr" ? "en" : "tr"];
  return (
    <div className="space-y-10">
      {intro && <p className="max-w-2xl text-lg text-muted">{intro}</p>}
      <AlbumView album={album} locale={locale} labels={m.album} />
    </div>
  );
}
