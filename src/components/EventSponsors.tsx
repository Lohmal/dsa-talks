"use client";

import SponsorGrid from "@/components/SponsorGrid";
import { Container, SectionHeading } from "./ui";
import { shownSponsorGroups } from "@/lib/sponsors";
import { useLanguage } from "@/i18n/LanguageProvider";

// The sponsors on the event page, when "Ana sayfada göster" is ticked and there is at least one.
export default function EventSponsors() {
  const { m, locale, sponsors } = useLanguage();
  if (!sponsors.showOnHome || !shownSponsorGroups(sponsors).length) return null;
  const intro = sponsors.intro[locale] || sponsors.intro[locale === "tr" ? "en" : "tr"] || m.sponsors.intro;
  return (
    <section id="sponsors" className="scroll-mt-24 bg-surface py-20 sm:py-28">
      <Container>
        <SectionHeading eyebrow={m.sponsors.eyebrow} title={m.sponsors.title} text={intro} />
        <div className="mt-12">
          <SponsorGrid sponsors={sponsors} locale={locale} heading="text-ink" />
        </div>
      </Container>
    </section>
  );
}
