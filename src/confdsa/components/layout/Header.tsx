"use client";

import Link from "@/confdsa/components/ui/Link";
import { usePathname } from "@/confdsa/components/ui/Link";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { CalendarIcon, ChevronDownIcon, MapPinIcon, MenuIcon } from "@/confdsa/components/ui/Icons";
import Logo from "./Logo";
import LanguageSwitcher from "./LanguageSwitcher";
import MobileMenu from "./MobileMenu";
import { isActive } from "./navActive";
import { navIcons } from "./navIcons";
import { visibleNavigation, type NavItem } from "@/confdsa/config/navigation";
import { useLanguage } from "@/confdsa/i18n/LanguageProvider";

// Room kept for the "More" button when not every page fits in the menu bar.
const MORE_WIDTH = 110;

const dropdownClass =
  "invisible absolute top-full min-w-56 translate-y-1 rounded-b-md border-t-[3px] border-brand bg-white py-2 opacity-0 shadow-xl transition-all group-hover:visible group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100";

export default function Header() {
  const { m, pages } = useLanguage();
  const items = visibleNavigation(pages);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Stable so the drawer's Escape/scroll-lock effect does not re-run on every render.
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }, [setMenuOpen]);

  // How many menu entries fit in the bar; the rest go under "More". Measured on a hidden copy
  // of the full menu, again whenever the bar changes width or the pages/language change.
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLUListElement>(null);
  const [fits, setFits] = useState(items.length);
  const signature = items.map((item) => `${item.key}:${m.nav[item.key]}`).join("|");
  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = measureRef.current;
    if (!nav || !measure) return;
    const update = () => {
      const widths = Array.from(measure.children, (child) => (child as HTMLElement).offsetWidth);
      const room = nav.clientWidth;
      const total = widths.reduce((sum, width) => sum + width, 0);
      if (total <= room) return setFits(widths.length);
      let used = MORE_WIDTH;
      let count = 0;
      while (count < widths.length && used + widths[count] <= room) used += widths[count++];
      setFits(count);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [signature]);

  const shown = items.slice(0, fits);
  const more = items.slice(fits);

  const entry = (item: NavItem, measuring = false) => {
    const Icon = navIcons[item.key];
    const active = !measuring && isActive(pathname, item);
    return (
      <li key={item.href} className="group relative">
        <Link
          href={item.href}
          tabIndex={measuring ? -1 : undefined}
          className={`relative flex h-14 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-semibold transition-colors after:absolute after:inset-x-3 after:bottom-0 after:h-0.75 after:bg-brand after:transition-transform hover:text-white ${
            active ? "text-white after:scale-x-100" : "text-white/75 after:scale-x-0 hover:after:scale-x-100"
          }`}
        >
          <Icon className={`size-4 shrink-0 ${active ? "text-brand" : "opacity-70"}`} />
          {m.nav[item.key]}
          {item.children && <ChevronDownIcon aria-hidden className="size-3.5" />}
        </Link>
        {item.children && !measuring && (
          <ul className={`${dropdownClass} left-0`}>{item.children.map((child) => dropdownLink(child))}</ul>
        )}
      </li>
    );
  };

  const dropdownLink = (item: NavItem, indent = false) => {
    const Icon = navIcons[item.key];
    return (
      <li key={`${indent}-${item.href}`}>
        <Link
          href={item.href}
          className={`flex items-center gap-2.5 whitespace-nowrap py-2.5 pr-4 text-sm font-medium hover:bg-surface hover:text-brand ${
            indent ? "pl-10" : "pl-4"
          } ${pathname === item.href ? "text-brand" : "text-navy"}`}
        >
          <Icon className="size-4 shrink-0 text-brand/80" />
          {m.nav[item.key]}
        </Link>
      </li>
    );
  };

  return (
    <>
      {/* Logo bar */}
      <div className="border-b border-line bg-white">
        {/* Same width and padding as the menu bar below so both rows line up */}
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo />
            <span aria-hidden className="hidden h-9 w-px bg-line md:block" />
            <p className="hidden max-w-56 text-xs font-semibold leading-snug text-navy/80 md:block">
              {m.meta.conferenceName}
            </p>
          </div>
          <div className="flex items-center gap-5">
            <ul className="hidden items-center gap-5 text-sm font-medium text-navy lg:flex">
              <li className="flex items-center gap-2">
                <CalendarIcon className="size-4 text-brand" />
                {m.meta.dateRange}
              </li>
              <li className="flex items-center gap-2">
                <MapPinIcon className="size-4 text-brand" />
                {m.meta.city}
              </li>
            </ul>
            <LanguageSwitcher />
          </div>
        </div>
      </div>

      {/* Main navigation */}
      <header className="sticky top-0 z-50 bg-navy shadow-md shadow-navy/20">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <nav ref={navRef} aria-label="Main" className="relative hidden min-w-0 flex-1 xl:block">
            <ul className="flex items-center">
              {shown.map((item) => entry(item))}
              {more.length > 0 && (
                <li className="group relative">
                  <button
                    type="button"
                    aria-haspopup="true"
                    className={`relative flex h-14 items-center gap-1.5 whitespace-nowrap px-2.5 text-[13px] font-semibold transition-colors hover:text-white ${
                      more.some((item) => isActive(pathname, item)) ? "text-white" : "text-white/75"
                    }`}
                  >
                    <MenuIcon className="size-4 shrink-0 opacity-70" />
                    {m.nav.more}
                    <ChevronDownIcon aria-hidden className="size-3.5" />
                  </button>
                  <ul className={`${dropdownClass} right-0`}>
                    {more.flatMap((item) => [
                      dropdownLink(item),
                      ...(item.children ?? []).filter((child) => child.href !== item.href).map((child) => dropdownLink(child, true)),
                    ])}
                  </ul>
                </li>
              )}
            </ul>
            {/* The full menu, invisible, only to measure what fits. */}
            <div aria-hidden inert className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden">
              <ul ref={measureRef} className="flex w-max">
                {items.map((item) => entry(item, true))}
              </ul>
            </div>
          </nav>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-expanded={menuOpen}
            aria-haspopup="dialog"
            className="flex h-11 items-center gap-2 rounded-md px-2 text-sm font-semibold text-white hover:bg-white/10 xl:hidden"
          >
            <MenuIcon className="size-6" />
            {m.nav.menu}
          </button>
        </div>
      </header>

      <MobileMenu open={menuOpen} onClose={closeMenu} items={items} />
    </>
  );
}
