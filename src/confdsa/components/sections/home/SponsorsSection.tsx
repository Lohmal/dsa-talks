"use client";

import Container from "@/confdsa/components/ui/Container";
import Button from "@/confdsa/components/ui/Button";
import SectionTitle from "@/confdsa/components/ui/SectionTitle";
import SponsorGrid from "@/components/SponsorGrid";
import { isPageEnabled } from "@/confdsa/config/navigation";
import { shownSponsorGroups } from "@/lib/sponsors";
import { useLanguage } from "@/confdsa/i18n/LanguageProvider";

// The sponsors on the home page, when "Ana sayfada göster" is ticked and there is at least one;
// links to the /sponsors page when that page is published.
export default function SponsorsSection() {
  const { m, locale, sponsors, pages } = useLanguage();
  if (!sponsors.showOnHome || !shownSponsorGroups(sponsors).length) return null;
  const intro = sponsors.intro[locale] || sponsors.intro[locale === "tr" ? "en" : "tr"] || m.sponsors.intro;
  return (
    <section className="py-16">
      <Container>
        <SectionTitle title={m.sponsors.title} subtitle={intro} />
        <div className="mt-10">
          <SponsorGrid sponsors={sponsors} locale={locale} />
        </div>
        {isPageEnabled(pages, "sponsors") && (
          <div className="mt-10 text-center">
            <Button href="/sponsors" variant="outline" className="rounded-lg">
              {m.sponsors.all}
            </Button>
          </div>
        )}
      </Container>
    </section>
  );
}
