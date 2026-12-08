// Turkish-aware address and certificate prefix made from a name; used by the new event form
// (as you type) and by the server when those fields are left empty.
const TR_SLUG: Record<string, string> = {
  ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", İ: "i", I: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u",
};

export const slugify = (raw: string) =>
  raw
    .replace(/[çÇğĞıİIöÖşŞüÜ]/g, (c) => TR_SLUG[c] ?? c)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

// "DSA102 – Veri Yapıları" → "DSA102"; "Veri Günleri" → "VERI"; 2–8 letters or digits.
export const prefixOf = (name: string) => {
  const slug = slugify(name);
  const first = slug.split("-")[0] ?? "";
  return (first.length >= 2 ? first : slug.replace(/-/g, "")).slice(0, 8).toUpperCase();
};
