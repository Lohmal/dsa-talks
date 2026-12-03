"use client";

import SponsorGrid from "@/components/SponsorGrid";
import { useLanguage } from "@/confdsa/i18n/LanguageProvider";

// The /sponsors page of the shown year.
export default function ConferenceSponsors() {
  const { m, locale, sponsors } = useLanguage();
  const intro = sponsors.intro[locale] || sponsors.intro[locale === "tr" ? "en" : "tr"] || m.sponsors.intro;
  return (
    <div className="space-y-10">
      <p className="max-w-2xl text-lg text-muted">{intro}</p>
      <SponsorGrid sponsors={sponsors} locale={locale} />
    </div>
  );
}
