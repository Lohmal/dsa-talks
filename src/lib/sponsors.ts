// The sponsors of a year (İçerik → Sponsorlar), in groups such as "Main sponsor" and "Supporters".
// showOnHome: a sponsors section on the home page (CONFDSA) or the event page; CONFDSA also has a
// /sponsors page, published under "Yayındaki sayfalar".
type Pair = { tr: string; en: string };

export type Sponsor = { name: string; logo: string; url: string };
export type SponsorGroup = { title: Pair; items: Sponsor[] };
export type Sponsors = { showOnHome: boolean; intro: Pair; groups: SponsorGroup[] };

export const emptySponsor = (): Sponsor => ({ name: "", logo: "", url: "" });
export const emptySponsorGroup = (): SponsorGroup => ({ title: { tr: "", en: "" }, items: [] });

export const sponsorDefaults = (): Sponsors => ({
  showOnHome: false,
  intro: { tr: "", en: "" },
  groups: [{ title: { tr: "Sponsorlar", en: "Sponsors" }, items: [] }],
});

// Groups with at least one sponsor that has a name or a logo.
export const shownSponsorGroups = (sponsors: Sponsors) =>
  sponsors.groups
    .map((group) => ({ ...group, items: group.items.filter((item) => item.name || item.logo) }))
    .filter((group) => group.items.length);
