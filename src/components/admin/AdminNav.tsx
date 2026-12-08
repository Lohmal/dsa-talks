"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3,
  CalendarRange,
  ChevronsUpDown,
  ExternalLink,
  FilePenLine,
  Copy,
  FolderTree,
  Globe,
  LayoutDashboard,
  ListChecks,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquareText,
  QrCode,
  Settings2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout, selectEdition } from "@/app/(event)/admin/actions";
import Select from "./Select";

// The first group works on the event year chosen at the top; the second on the whole site.
const groups = [
  {
    title: "Seçili yıl",
    items: [
      { href: "/admin", label: "Genel Bakış", icon: LayoutDashboard },
      { href: "/admin/content", label: "İçerik", icon: FilePenLine },
      { href: "/admin/responses", label: "Yanıtlar", icon: MessageSquareText },
      { href: "/admin/settings", label: "Anket Ayarları", icon: Settings2 },
      { href: "/admin/questions", label: "Sorular", icon: ListChecks },
      { href: "/admin/qr", label: "QR Kod", icon: QrCode },
    ],
  },
  {
    title: "Genel",
    items: [
      { href: "/admin/events", label: "Etkinlikler ve Yıllar", icon: CalendarRange },
      { href: "/admin/courses", label: "Ders Karşılaştırma", icon: BarChart3 },
      { href: "/admin/samples", label: "Örnek Anketler", icon: Copy },
      { href: "/admin/users", label: "Yöneticiler", icon: Users },
      { href: "/admin/departments", label: "Bölümler", icon: FolderTree },
    ],
  },
];

export type EditionChoice = { id: string; label: string; group?: string };
// surveyHref: null for an earlier conference year (only the current one has a survey address).
// siteHref: null for a survey-only event (no public page).
export type CurrentEdition = EditionChoice & { siteHref: string | null; surveyHref: string | null };

const EASE = [0.22, 1, 0.36, 1] as const;

type User = { name: string; email: string };
// hasCourses: whether the admin sees a course (the course comparison needs one). surveysOnly: the
// admin sees course surveys only. superadmin: may manage the boxes. brand: see Brand.
type Props = {
  user: User;
  editions: EditionChoice[];
  current: CurrentEdition;
  hasCourses: boolean;
  surveysOnly: boolean;
  superadmin: boolean;
  brand: string | null;
  collapsed: boolean; // desktop sidebar folded to icons; kept in the admin-nav cookie
};

// Navy sidebar, fixed on large screens. On phones and tablets a top bar with a menu button
// opens the same sidebar as a drawer from the left.
export default function AdminNav(props: Props) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(props.collapsed);
  const toggle = () => {
    document.cookie = `admin-nav=${collapsed ? "open" : "closed"}; path=/admin; max-age=31536000; samesite=lax`;
    setCollapsed(!collapsed);
  };
  const menuButton = useRef<HTMLButtonElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    menuButton.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 flex items-center justify-between gap-4 bg-ink px-4 py-3 text-white shadow-lg shadow-ink/20 sm:px-6 lg:hidden">
        <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-brand" />
        <Brand brand={props.brand} />
        <button
          ref={menuButton}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="admin-drawer"
          className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold transition-colors hover:bg-white/20"
        >
          <Menu className="size-5" />
          Menü
        </button>
      </header>

      <aside
        className={`relative hidden bg-ink text-white transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col ${
          collapsed ? "lg:w-20" : "lg:w-68"
        }`}
      >
        <SidebarContent {...props} collapsed={collapsed} onToggle={toggle} />
      </aside>

      <AnimatePresence>
        {open && <Drawer key="drawer" {...props} collapsed={false} onClose={close} />}
      </AnimatePresence>
    </>
  );
}

function Drawer({ onClose, ...props }: Props & { onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div className="lg:hidden">
      <motion.div
        aria-hidden
        className="fixed inset-0 z-50 bg-ink-deep/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={onClose}
      />
      <motion.aside
        id="admin-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Yönetim menüsü"
        className="fixed inset-y-0 left-0 z-50 flex w-[min(19rem,85vw)] flex-col bg-ink text-white shadow-2xl shadow-black/40"
        initial={{ x: "-100%" }}
        animate={{ x: 0 }}
        exit={{ x: "-100%" }}
        transition={{ duration: 0.3, ease: EASE }}
      >
        <button
          ref={closeButton}
          type="button"
          onClick={onClose}
          aria-label="Menüyü kapat"
          className="absolute right-4 top-6 z-10 grid size-9 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20"
        >
          <X className="size-5" />
        </button>
        <SidebarContent {...props} onNavigate={onClose} />
      </motion.aside>
    </div>
  );
}

// The name of the chosen year's event (CONFDSA, DSATalks, …), or for a course survey (brand null)
// the "Ders Anketi Yönetim Paneli".
const WORDMARKS: Record<string, [string, string]> = { CONFDSA: ["CONF", "DSA"], DSATalks: ["DSA", "Talks"] };

function Brand({ brand }: { brand: string | null }) {
  const [plain, accent] = brand === null ? ["ANK", "ET"] : (WORDMARKS[brand] ?? [brand, ""]);
  return (
    <Link href="/admin" className="relative block min-w-0">
      <span className={`block truncate font-black tracking-[-0.04em] ${brand && brand.length > 12 ? "text-lg" : "text-2xl"}`}>
        {plain}
        <span className="text-brand">{accent}</span>
      </span>
      <span className="mt-0.5 block text-[0.65rem] font-bold uppercase tracking-[0.3em] text-white/50">
        {brand === null ? "Ders Anketi Yönetim Paneli" : "Yönetim Paneli"}
      </span>
    </Link>
  );
}

// onToggle: only the desktop sidebar folds; the phone drawer always shows everything.
function SidebarContent({
  user,
  editions,
  current,
  hasCourses,
  surveysOnly,
  superadmin,
  brand,
  collapsed,
  onToggle,
  onNavigate,
}: Props & { onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));
  const shown = (href: string) =>
    (href !== "/admin/courses" || hasCourses) && (!["/admin/departments", "/admin/samples"].includes(href) || superadmin);
  const labelOf = (href: string, label: string) => (href === "/admin/events" && surveysOnly ? "Ders Anketleri" : label);

  return (
    <>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-brand" />

      <div className={`space-y-5 py-7 ${collapsed ? "px-3" : "px-6"}`}>
        <div className={`flex items-start gap-2 ${collapsed ? "justify-center" : "justify-between"}`}>
          {!collapsed && <Brand brand={brand} />}
          {onToggle && (
            <button
              type="button"
              onClick={onToggle}
              aria-label={collapsed ? "Menüyü aç" : "Menüyü daralt"}
              title={collapsed ? "Menüyü aç" : "Menüyü daralt"}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            >
              {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
            </button>
          )}
        </div>
        <EditionPicker editions={editions} current={current} label={surveysOnly ? "Anket" : "Etkinlik ve yıl"} compact={collapsed} />
      </div>

      <nav
        aria-label="Yönetim"
        className="flex-1 space-y-6 overflow-y-auto px-3 [scrollbar-color:rgb(255_255_255/0.15)_transparent] [scrollbar-width:thin]"
      >
        {groups.map((group) => (
          <div key={group.title}>
            {collapsed ? (
              <hr className="mx-3 mb-2 border-white/10" />
            ) : (
              <p className="mb-2 px-3 text-[0.65rem] font-bold uppercase tracking-[0.25em] text-white/40">{group.title}</p>
            )}
            <ul className="space-y-1">
              {group.items.filter(({ href }) => shown(href)).map(({ href, label, icon: Icon }) => {
                const active = isActive(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? labelOf(href, label) : undefined}
                      className={`flex items-center gap-3 rounded-xl py-2.5 text-sm font-semibold transition-colors ${collapsed ? "justify-center" : "px-3"} ${
                        active ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/6 hover:text-white"
                      }`}
                    >
                      <NavIcon icon={Icon} active={active} />
                      <span className={collapsed ? "sr-only" : undefined}>{labelOf(href, label)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={`space-y-3 border-t border-white/10 py-5 ${collapsed ? "px-3" : "px-6"}`}>
        {current.siteHref && (
          <Link
            href={current.siteHref}
            target="_blank"
            title={collapsed ? "Sayfayı aç" : undefined}
            className={`flex items-center gap-2 text-sm font-semibold text-white/70 hover:text-white ${collapsed ? "justify-center" : ""}`}
          >
            <Globe className="size-4" />
            <span className={collapsed ? "sr-only" : undefined}>Sayfayı aç</span>
          </Link>
        )}
        {current.surveyHref && (
          <Link
            href={current.surveyHref}
            target="_blank"
            title={collapsed ? "Anket sayfasını aç" : undefined}
            className={`flex items-center gap-2 text-sm font-semibold text-white/70 hover:text-white ${collapsed ? "justify-center" : ""}`}
          >
            <ExternalLink className="size-4" />
            <span className={collapsed ? "sr-only" : undefined}>Anket sayfasını aç</span>
          </Link>
        )}
        <div className={collapsed ? "sr-only" : "min-w-0"}>
          <p className="truncate text-sm font-bold">{user.name}</p>
          <p className="truncate text-xs text-white/55">{user.email}</p>
        </div>
        <form action={logout}>
          <LogoutButton compact={collapsed} />
        </form>
      </div>
    </>
  );
}

// Which event year the "Seçili yıl" pages work on; the choice is kept in a cookie.
// compact: the folded sidebar shows the picker as an icon that opens the same list.
function EditionPicker({
  editions,
  current,
  label,
  compact,
}: {
  editions: EditionChoice[];
  current: CurrentEdition;
  label: string;
  compact: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className={compact ? "flex justify-center" : undefined}>
      {!compact && <p className="mb-1.5 text-[0.65rem] font-bold uppercase tracking-[0.25em] text-white/40">{label}</p>}
      <Select
        icon={compact ? <ChevronsUpDown className="size-5" /> : undefined}
        label={label}
        value={current.id}
        options={editions.map(({ id, label, group }) => ({ value: id, label, group }))}
        loading={pending}
        disabled={pending}
        searchable
        searchPlaceholder="Etkinlik veya anket ara…"
        onChange={(id) =>
          startTransition(async () => {
            await selectEdition(id);
            router.refresh();
          })
        }
      />
    </div>
  );
}

// The icon turns into a spinner while the clicked page is loading.
function NavIcon({ icon: Icon, active }: { icon: LucideIcon; active: boolean }) {
  const { pending } = useLinkStatus();
  return (
    <span
      className={`grid size-8 shrink-0 place-items-center rounded-lg ${
        active || pending ? "bg-brand text-white" : "bg-white/[0.07] text-white/70"
      }`}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}
    </span>
  );
}

function LogoutButton({ compact }: { compact: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      title={compact ? "Çıkış yap" : undefined}
      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-sm font-semibold transition-colors hover:bg-white/20 disabled:opacity-70"
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
      <span className={compact ? "sr-only" : undefined}>Çıkış yap</span>
    </button>
  );
}
