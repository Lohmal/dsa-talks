"use client";

import { MotionConfig, motion } from "motion/react";
import { locales, useLanguage } from "@/i18n/LanguageProvider";
import { splitName } from "@/lib/eventName";

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-7xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

// The red band at the top of the event template's inner pages (committees, album, survey,
// certificate check, KVKK), as on the poster. narrow: the survey pages' band, whose content
// overlaps it from below.
export function PageBand({
  eyebrow,
  title,
  intro,
  narrow = false,
  children,
}: {
  eyebrow: string;
  title: string;
  intro?: string;
  narrow?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <section
      className={`relative overflow-hidden bg-[linear-gradient(115deg,#e41f35_0%,#d7182a_45%,#ab1022_100%)] text-white ${
        narrow ? "pb-28 pt-12 sm:pt-16" : "py-14 sm:py-20"
      }`}
    >
      <svg aria-hidden viewBox="0 0 600 600" className="absolute -right-48 -top-40 size-152 opacity-60">
        {[120, 200, 280].map((r) => (
          <circle key={r} cx="300" cy="300" r={r} fill="none" stroke="white" strokeOpacity="0.14" />
        ))}
      </svg>
      <Container className={`relative ${narrow ? "max-w-3xl" : ""}`}>
        <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.38em] text-white/85">
          <span aria-hidden className="h-0.5 w-8 bg-white" />
          {eyebrow}
        </p>
        <h1 className={`mt-4 font-black ${narrow ? "text-3xl tracking-[-0.02em] sm:text-5xl" : "text-4xl tracking-[-0.03em] sm:text-6xl"}`}>
          {title}
        </h1>
        {intro && <p className={`${narrow ? "mt-4" : "mt-3"} max-w-2xl text-white/85 sm:text-lg`}>{intro}</p>}
        {children}
      </Container>
    </section>
  );
}

// The event name set in the poster's colours; stands in for a logo.
export function Wordmark({ light = false, className = "" }: { light?: boolean; className?: string }) {
  const { m } = useLanguage();
  const [head, tail] = splitName(m.meta.name);
  return (
    <span className={`font-black tracking-[-0.04em] ${className}`}>
      <span className={light ? "text-white" : "text-brand"}>{head}</span>
      <span className={light ? "text-brand" : "text-ink"}>{tail}</span>
    </span>
  );
}

// The brand in the top bars: the year's logos (İçerik → Bilgiler ve bağlantılar), a thin rule,
// then the event's logo or its name in letters.
export function Brand() {
  const { m, site } = useLanguage();
  const logos = site.logos.filter((logo) => logo.image);
  return (
    <span className="flex items-center gap-3">
      {logos.map((logo, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- a file of the site or an uploaded logo
        <img key={index} src={logo.image} alt={logo.alt} className="h-12 w-auto max-w-32 object-contain sm:h-14" />
      ))}
      {logos.length > 0 && <span aria-hidden className="h-9 w-px bg-line" />}
      {site.eventLogo ? (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded logo
        <img src={site.eventLogo} alt={m.meta.name} className="h-10 w-auto max-w-48 object-contain sm:h-12" />
      ) : (
        <Wordmark />
      )}
    </span>
  );
}

// Small letter-spaced label with a rule in front, like "— EVENT INVITATION" on the poster.
export function Eyebrow({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <p
      className={`flex items-center gap-4 text-xs font-bold uppercase tracking-[0.38em] sm:text-sm ${
        light ? "text-white" : "text-brand"
      }`}
    >
      <span aria-hidden className={`h-0.5 w-10 ${light ? "bg-white" : "bg-brand"}`} />
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  text,
  light = false,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  light?: boolean;
}) {
  return (
    <div className="max-w-2xl">
      <Eyebrow light={light}>{eyebrow}</Eyebrow>
      <h2
        className={`mt-4 text-3xl font-extrabold tracking-[-0.03em] sm:text-5xl ${light ? "text-white" : "text-ink"}`}
      >
        {title}
      </h2>
      {text && <p className={`mt-4 text-lg ${light ? "text-white/70" : "text-muted"}`}>{text}</p>}
    </div>
  );
}

export function LanguageSwitcher({ light = false }: { light?: boolean }) {
  const { locale, setLocale, m } = useLanguage();

  return (
    <div
      role="group"
      aria-label={m.nav.language}
      className={`inline-flex rounded-full p-0.5 text-xs font-bold ${
        light ? "bg-white/10 ring-1 ring-white/15" : "bg-surface ring-1 ring-line"
      }`}
    >
      {locales.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLocale(code)}
          aria-pressed={locale === code}
          className={`rounded-full px-3 py-1.5 uppercase transition-colors ${
            locale === code
              ? light
                ? "bg-white text-ink"
                : "bg-ink text-white"
              : light
                ? "text-white/70 hover:text-white"
                : "text-muted hover:text-ink"
          }`}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

// Fades content up into view once while scrolling. The markup is the same on the server and in
// the browser (choosing it by the reduced-motion setting made hydration fail and could leave the
// content invisible); for visitors who prefer reduced motion, MotionConfig drops the movement
// and keeps only the fade.
export function FadeIn({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={className}
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "0px 0px -80px 0px" }}
        transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}
