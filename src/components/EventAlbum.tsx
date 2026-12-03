"use client";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AlbumView from "@/components/AlbumView";
import { Container, PageBand } from "@/components/ui";
import { useLanguage } from "@/i18n/LanguageProvider";

// The album page of an event year: the red band of the committees page, then the album on the
// light page background.
export default function EventAlbum() {
  const { m, locale, album } = useLanguage();
  const intro = album.intro?.[locale] || album.intro?.[locale === "tr" ? "en" : "tr"];
  return (
    <>
      <Header />
      <main>
        <PageBand eyebrow={`${m.meta.name} ${m.meta.year}`} title={m.nav.album} intro={intro || m.meta.dateRange} />
        <div className="bg-surface py-14 sm:py-20">
          <Container>
            <AlbumView album={album} locale={locale} labels={m.album} heading="text-ink" />
          </Container>
        </div>
      </main>
      <Footer />
    </>
  );
}
