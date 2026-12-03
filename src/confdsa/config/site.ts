// Conference details outside the texts (../i18n/messages/*.json). These are the defaults;
// the admin panel can change all of them per year.
export const site = {
  // The logos in the top bar and the footer, left to right (image + description for screen
  // readers); an empty list shows none. showWordmark: "ConfDSA <year>" in letters beside them.
  logos: [{ image: "/brand/logo-192.png", alt: "CONFDSA" }],
  showWordmark: true,
  url: "https://confdsa.atu.edu.tr",
  email: "confdsa@atu.edu.tr",
  // Instagram account name; empty hides it.
  instagram: "atu_dsa",
  // Social accounts: full addresses (https://…); empty ones are not shown.
  linkedin: "",
  github: "",
  youtube: "",
  x: "",
  facebook: "",
  universityUrl: "https://www.atu.edu.tr",
  departmentUrl: "https://vba.atu.edu.tr",

  // Used for the map on the Contact page and the "Get directions" link.
  mapQuery: "Adana Alparslan Türkeş Bilim ve Teknoloji Üniversitesi",
  // Fill these in when they are ready; empty values show an "Available soon" state.
  // Abstract submission page: each card can be hidden; shown with an empty address it says "Coming soon".
  showAbstractTemplate: true,
  abstractTemplateUrl: "",
  showCmt: true,
  cmtUrl: "",

  // The poster on the home page, per language.
  posterImage: { en: "/uploads/images/poster-confdsa-poster-en.webp", tr: "/uploads/images/poster-confdsa-poster-tr.webp" },
  posterPdf: { en: "/uploads/files/poster-confdsa-poster-en.pdf", tr: "/uploads/files/poster-confdsa-poster-tr.pdf" },
};
