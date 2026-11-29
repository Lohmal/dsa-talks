"use client";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AlbumView from "@/components/AlbumView";
import { useLanguage } from "@/i18n/LanguageProvider";

// The album page of an event year, between the event's menu and footer.
export default function EventAlbum() {
  const { m, locale, album } = useLanguage();
  return (
    <>
      <Header />
      <main>
        <AlbumView album={album} locale={locale} labels={m.album} name={m.meta.name} year={m.meta.year} dateRange={m.meta.dateRange} />
      </main>
      <Footer />
    </>
  );
}
