"use client";

import Link from "next/link";
import { Brand, Container, LanguageSwitcher, PageBand } from "./ui";
import { setConsent } from "@/lib/consent";
import { useLanguage } from "@/i18n/LanguageProvider";

// Frame for the stand-alone pages (survey, certificate check): white bar with the wordmark
// and language switch, a red title band, the content card lifted over it, and a back link.
export default function PublicShell({
  title,
  intro,
  children,
}: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const { m, base } = useLanguage();

  return (
    <div className="flex min-h-svh flex-col bg-surface">
      <header className="border-t-4 border-brand bg-white">
        <Container className="flex h-16 items-center justify-between">
          <Link href={base} className="text-2xl">
            <Brand />
          </Link>
          <LanguageSwitcher />
        </Container>
      </header>

      <PageBand eyebrow={m.meta.name} title={title} intro={intro} narrow />

      <main className="relative -mt-16 flex-1 pb-16">
        <Container className="max-w-3xl">{children}</Container>
      </main>

      <footer className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-line bg-white px-4 py-6 text-center text-sm text-muted">
        <Link href={base} className="font-semibold text-ink hover:text-brand">
          {m.survey.backHome.replaceAll("{event}", m.meta.name)}
        </Link>
        <Link href="/kvkk" className="font-semibold text-muted hover:text-brand">
          {m.kvkk.link}
        </Link>
        <button type="button" onClick={() => setConsent("unset")} className="font-semibold text-muted hover:text-brand">
          {m.cookies.settings}
        </button>
      </footer>
    </div>
  );
}
