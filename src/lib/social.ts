// The social media accounts of a year (İçerik → Bilgiler ve bağlantılar). Empty ones are not
// shown. Instagram takes the account name (or its address); the others their full address.
export const SOCIAL = [
  { key: "instagram", name: "Instagram" },
  { key: "linkedin", name: "LinkedIn" },
  { key: "github", name: "GitHub" },
  { key: "youtube", name: "YouTube" },
  { key: "x", name: "X" },
  { key: "facebook", name: "Facebook" },
] as const;

export type SocialKey = (typeof SOCIAL)[number]["key"];
export type SocialLink = { key: SocialKey; name: string; href: string; label: string };

const tidy = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "");

export function socialLinks(site: Partial<Record<SocialKey, string>>): SocialLink[] {
  return SOCIAL.flatMap(({ key, name }) => {
    const value = site[key]?.trim() ?? "";
    if (!value) return [];
    if (key === "instagram" && !/^https?:\/\//.test(value)) {
      const handle = value.replace(/^@/, "");
      return [{ key, name, href: `https://www.instagram.com/${handle}`, label: `@${handle}` }];
    }
    // Only web addresses: anything else (e.g. "javascript:") is left out.
    if (!/^https?:\/\/[^\s]+$/.test(value)) return [];
    const label = key === "instagram" ? `@${tidy(value).split("/").pop()}` : tidy(value);
    return [{ key, name, href: value, label }];
  });
}
