"use client";

import AlbumView from "@/components/AlbumView";
import { useLanguage } from "@/confdsa/i18n/LanguageProvider";

export default function ConferenceAlbum() {
  const { m, locale, album } = useLanguage();
  return (
    <AlbumView album={album} locale={locale} labels={m.album} name={m.meta.shortName} year={m.meta.year} dateRange={m.meta.dateRange} />
  );
}
