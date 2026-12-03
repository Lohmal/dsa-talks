"use client";

import { useLanguage } from "@/confdsa/i18n/LanguageProvider";
import Link from "@/confdsa/components/ui/Link";

// The year's logos (İçerik → Bilgiler ve bağlantılar) with "ConfDSA <year>" beside them unless
// switched off; links to the home page.
export default function Logo({ light = false, size = 44 }: { light?: boolean; size?: number }) {
  const { m, site } = useLanguage();
  const logos = site.logos.filter((logo) => logo.image);
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3 whitespace-nowrap" aria-label="CONFDSA – Home">
      {logos.map((logo, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- a file of the site or an uploaded logo
        <img
          key={index}
          src={logo.image}
          alt={logo.alt}
          style={{ height: size }}
          className={`w-auto max-w-40 object-contain ${light && logo.image === "/brand/logo-192.png" ? "rounded-full ring-2 ring-white/15" : ""}`}
        />
      ))}
      {(site.showWordmark || logos.length === 0) && (
        <span className={`text-lg tracking-tight ${light ? "text-white" : "text-navy"}`}>
          <span className="font-extrabold uppercase">
            Conf<span className="text-red-600">DSA</span> {m.meta.year}
          </span>
        </span>
      )}
    </Link>
  );
}
