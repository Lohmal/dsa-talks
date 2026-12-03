import { shownSponsorGroups, type Sponsors } from "@/lib/sponsors";

type Locale = "tr" | "en";
const pick = (pair: { tr: string; en: string }, locale: Locale) => pair[locale] || pair[locale === "tr" ? "en" : "tr"];

// The sponsors of a year as logo cards, group by group (the group titles only when there are
// several groups or the one group has a title). Used by both site templates, so it sticks to the
// colours they share; heading: the heading colour of the site.
export default function SponsorGrid({ sponsors, locale, heading = "text-navy" }: { sponsors: Sponsors; locale: Locale; heading?: string }) {
  const groups = shownSponsorGroups(sponsors);
  return (
    <div className="space-y-10">
      {groups.map((group, index) => (
        <section key={index}>
          {(groups.length > 1 || pick(group.title, locale)) && (
            <h3 className={`mb-4 text-center text-xs font-extrabold uppercase tracking-[0.3em] ${heading}`}>{pick(group.title, locale)}</h3>
          )}
          <ul className="flex flex-wrap justify-center gap-4">
            {group.items.map((sponsor, i) => {
              const card = (
                <>
                  {sponsor.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element -- an uploaded logo
                    <img src={sponsor.logo} alt={sponsor.name} loading="lazy" className="max-h-16 max-w-full object-contain" />
                  ) : (
                    <span className={`text-center text-lg font-extrabold ${heading}`}>{sponsor.name}</span>
                  )}
                </>
              );
              const box = "flex h-28 w-44 items-center justify-center rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line sm:w-52";
              // Only web addresses become links.
              return (
                <li key={i}>
                  {/^https?:\/\//.test(sponsor.url) ? (
                    <a href={sponsor.url} target="_blank" rel="noopener noreferrer" title={sponsor.name} className={`${box} transition-shadow hover:shadow-lg`}>
                      {card}
                    </a>
                  ) : (
                    <div title={sponsor.name} className={box}>
                      {card}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
