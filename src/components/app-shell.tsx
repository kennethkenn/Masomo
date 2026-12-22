"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  BookOpenCheck,
  CalendarCheck2,
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ClipboardCheck,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ScrollText,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { can, moduleEnabled, ROLE_LABELS, type Capability, type ModuleKey, type Role } from "@/lib/rbac";
import { initials } from "@/lib/utils";
import { signOut } from "@/lib/actions/auth";
import { LogoMark, MasomoWordmark } from "./logo";
import { Avatar, Kbd, ThemeToggle } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  capability: Capability;
  section: "Main" | "People" | "Operations" | "School";
  module?: ModuleKey;
  exact?: boolean;
}

const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, capability: "dashboard.view", section: "Main", exact: true },
  { href: "/students", label: "Students", icon: Users, capability: "students.view", section: "Main" },
  { href: "/attendance", label: "Attendance", icon: CalendarCheck2, capability: "attendance.view", section: "Main" },
  { href: "/exams", label: "Exams", icon: ClipboardCheck, capability: "exams.view", section: "Main", module: "EXAMS" },
  { href: "/finance", label: "Finance", icon: Wallet, capability: "finance.view", section: "Main", module: "FINANCE" },
  { href: "/timetable", label: "Timetable", icon: CalendarDays, capability: "timetable.view", section: "Main", module: "TIMETABLE" },
  { href: "/reports", label: "Reports", icon: FileBarChart, capability: "reports.view", section: "Main", module: "REPORTS" },
  { href: "/discipline", label: "Discipline", icon: ShieldAlert, capability: "discipline.view", section: "Operations", module: "DISCIPLINE" },
  { href: "/lesson-plans", label: "Lesson plans", icon: BookOpenCheck, capability: "lessonplans.view", section: "Operations", module: "LESSON_PLANS" },
  { href: "/inventory", label: "Inventory", icon: Package, capability: "inventory.view", section: "Operations", module: "INVENTORY" },
  { href: "/communication", label: "Communication", icon: MessageSquareText, capability: "communication.view", section: "Operations", module: "COMMUNICATION" },
  { href: "/staff", label: "Staff", icon: GraduationCap, capability: "staff.view", section: "People" },
  { href: "/accounts", label: "Accounts", icon: ShieldCheck, capability: "accounts.manage", section: "People" },
  { href: "/terms", label: "Terms", icon: CalendarRange, capability: "terms.manage", section: "School" },
  { href: "/settings", label: "Settings", icon: Settings, capability: "settings.view", section: "School" },
  { href: "/audit", label: "Audit log", icon: ScrollText, capability: "audit.view", section: "School" },
];

const SUBPAGE_LABELS: Record<string, string> = {
  "/students/new": "Admit learner",
  "/students": "Learner",
  "/staff/new": "Add staff",
  "/staff": "Staff member",
  "/accounts/new": "Add account",
  "/accounts": "Account",
  "/terms/new": "New term",
  "/terms": "Term",
  "/exams/new": "New exam",
  "/exams": "Exam",
  "/finance/collect": "Collect payment",
  "/finance/bill": "Bill individual learner",
  "/finance/structure": "Fee structures",
  "/timetable/new": "Generate",
  "/timetable": "Schedule",
  "/reports/report-card": "Report cards",
  "/reports/class-ranking": "Class ranking",
  "/reports/fee-statement": "Fee statements",
  "/reports/term-summary": "Term summary",
  "/settings/academic": "Academic structure",
  "/settings/modules": "Modules",
  "/inventory": "Inventory item",
  "/account": "Account",
};

const DEFAULT_BRAND = "#1f5c4a";

function hexToRgbChannels(hex: string): string {
  const cleaned = hex.trim().replace(/^#/, "");
  const expanded =
    cleaned.length === 3
      ? cleaned
          .split("")
          .map((char) => char + char)
          .join("")
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return "31, 92, 74";
  const value = Number.parseInt(expanded, 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

function navFor(role: Role, modules: { key: ModuleKey; enabled: boolean }[]) {
  return NAV.filter(
    (item) => can(role, item.capability) && (!item.module || moduleEnabled(modules, item.module)),
  );
}

function currentSection(pathname: string) {
  return (
    NAV.filter((item) => (item.exact ? pathname === item.href : pathname.startsWith(item.href)))
      .sort((a, b) => b.href.length - a.href.length)[0] ?? null
  );
}

export interface ShellUser {
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
}

export interface ShellSchool {
  name: string;
  primaryColor: string;
  logoUrl: string | null;
  modules: { key: ModuleKey; enabled: boolean }[];
}

export interface ShellTerm {
  label: string;
  year: number;
}

export function AppShell({
  user,
  school,
  term,
  children,
}: {
  user: ShellUser;
  school: ShellSchool;
  term: ShellTerm | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const nav = navFor(user.role, school.modules);
  const brand = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(school.primaryColor)
    ? school.primaryColor
    : DEFAULT_BRAND;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const section = currentSection(pathname);
  const subpage = Object.entries(SUBPAGE_LABELS).find(
    ([path]) => pathname === path || (pathname !== path && pathname.startsWith(`${path}/`)),
  )?.[1];
  const showSubpage = subpage && subpage !== section?.label && pathname !== section?.href;

  const sidebar = (onNavigate?: () => void) => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between border-b border-white/[0.06] px-4">
        <Link href="/" onClick={onNavigate} className="flex min-w-0 items-center gap-2.5">
          <LogoMark logoUrl={school.logoUrl} size={26} className="rounded" />
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold leading-tight text-white">
              {school.name}
            </p>
            {term ? (
              <p className="truncate text-[11px] leading-tight text-white/45">
                {term.label} {term.year}
              </p>
            ) : null}
          </div>
        </Link>
        {onNavigate ? (
          <button
            type="button"
            onClick={onNavigate}
            className="rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <nav className="scroll-thin flex-1 overflow-y-auto px-2.5 py-4">
        {(["Main", "Operations", "People", "School"] as const).map((group) => {
          const items = nav.filter((item) => item.section === group);
          if (!items.length) return null;
          return (
            <div key={group} className="mb-4 last:mb-0">
              {group !== "Main" ? <p className="sidebar-heading">{group}</p> : null}
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = item.exact
                    ? pathname === item.href
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        data-active={active}
                        aria-current={active ? "page" : undefined}
                        className="sidebar-link"
                      >
                        <Icon className="size-4 shrink-0 opacity-85" strokeWidth={1.75} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.06] px-4 py-3">
        <MasomoWordmark className="text-[12px] font-medium text-white/35" />
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen"
      style={
        {
          "--brand": brand,
          "--brand-rgb": hexToRgbChannels(brand),
        } as CSSProperties
      }
    >
      <div className="flex min-h-screen">
        <aside className="app-sidebar no-print fixed inset-y-0 left-0 z-30 hidden w-[232px] lg:block">
          {sidebar()}
        </aside>

        {mobileOpen ? (
          <div className="no-print fixed inset-0 z-50 lg:hidden">
            <button
              type="button"
              className="absolute inset-0 h-full w-full cursor-default bg-black/50"
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
            />
            <aside className="app-sidebar absolute inset-y-0 left-0 w-[256px] shadow-xl">
              {sidebar(() => setMobileOpen(false))}
            </aside>
          </div>
        ) : null}

        <div className="app-content flex min-w-0 flex-1 flex-col lg:pl-[232px]">
          <header className="no-print sticky top-0 z-20 border-b border-line bg-[var(--color-surface)]">
            <div className="flex h-14 items-center gap-3 px-4 sm:px-6 lg:px-8">
              <button
                type="button"
                className="btn btn-ghost btn-sm inline-grid size-8 place-items-center p-0 lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
              >
                <Menu className="size-4" />
              </button>

              <nav aria-label="breadcrumb" className="hidden min-w-0 md:block">
                <ol className="breadcrumb mb-0 text-[13px]">
                  {showSubpage && section ? (
                    <>
                      <li className="breadcrumb-item">
                        <Link href={section.href} className="text-muted hover:text-ink">
                          {section.label}
                        </Link>
                      </li>
                      <li className="breadcrumb-item active" aria-current="page">
                        {subpage}
                      </li>
                    </>
                  ) : (
                    <li className="breadcrumb-item active" aria-current="page">
                      {section?.label ?? (pathname === "/account" ? "Account" : "Masomo")}
                    </li>
                  )}
                </ol>
              </nav>

              <span className="truncate text-sm font-semibold text-ink md:hidden">
                {showSubpage ? subpage : section?.label ?? "Masomo"}
              </span>

              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="hidden h-8 items-center gap-2 rounded-md border border-line bg-canvas/70 px-2.5 text-xs text-muted transition-colors hover:border-muted/40 hover:text-ink sm:inline-flex"
                >
                  <Search className="size-3.5" />
                  <span>Jump to…</span>
                  <Kbd>Ctrl K</Kbd>
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  className="btn btn-ghost btn-sm inline-grid size-8 place-items-center p-0 sm:hidden"
                  aria-label="Search"
                >
                  <Search className="size-4" />
                </button>

                <ThemeToggle />

                <details className="relative">
                  <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-canvas [&::-webkit-details-marker]:hidden">
                    <Avatar initials={initials(user.name)} size="sm" />
                    <span className="hidden max-w-[140px] truncate text-[13px] font-medium text-ink xl:block">
                      {user.name}
                    </span>
                    <ChevronDown className="hidden size-3.5 text-muted xl:block" />
                  </summary>
                  <div className="dropdown-menu show absolute right-0 top-full z-50 mt-1.5 w-56">
                    <div className="border-b border-line px-3.5 py-2.5">
                      <p className="truncate text-[13px] font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-xs text-muted">{ROLE_LABELS[user.role]} · {user.email}</p>
                    </div>
                    <Link href="/account" className="dropdown-item block text-[13px]">
                      Account &amp; password
                    </Link>
                    <form action={signOut} className="border-t border-line">
                      <button
                        type="submit"
                        className="dropdown-item flex items-center gap-2 text-[13px] text-danger"
                      >
                        <LogOut className="size-3.5" /> Sign out
                      </button>
                    </form>
                  </div>
                </details>
              </div>
            </div>
          </header>

          {user.mustChangePassword ? (
            <div
              role="alert"
              className="no-print alert alert-warning mb-0 rounded-none border-x-0 border-t-0 px-4 py-2 text-center text-xs"
            >
              You are using a temporary password.{" "}
              <Link href="/account" className="font-semibold underline">
                Change it now
              </Link>
              .
            </div>
          ) : null}

          <main className="app-main mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} nav={nav} />
    </div>
  );
}

function CommandPalette({
  open,
  onClose,
  nav,
}: {
  open: boolean;
  onClose: () => void;
  nav: NavItem[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const normalized = query.trim().toLowerCase();
  const matches = nav.filter(
    (item) =>
      !normalized ||
      item.label.toLowerCase().includes(normalized) ||
      item.href.toLowerCase().includes(normalized),
  );

  return (
    <div
      className="no-print fixed inset-0 z-[1080] flex items-start justify-center px-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Search pages"
    >
      <button
        type="button"
        className="absolute inset-0 h-full w-full cursor-default bg-black/45"
        aria-label="Close search"
        onClick={onClose}
      />
      <div className="relative w-full max-w-md overflow-hidden rounded-lg border border-line bg-[var(--color-surface)] shadow-xl">
        <div className="flex items-center gap-2 border-b border-line px-3.5">
          <Search className="size-4 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Jump to a page…"
            className="h-11 flex-1 border-0 bg-transparent px-1 text-sm text-ink outline-none placeholder:text-muted/70"
          />
          <Kbd>Esc</Kbd>
        </div>
        <div className="max-h-[56vh] overflow-y-auto p-1.5">
          {matches.length ? (
            matches.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] text-ink hover:bg-canvas"
                >
                  <Icon className="size-4 text-muted" />
                  <span>{item.label}</span>
                  <span className="ml-auto text-xs text-muted">{item.href}</span>
                </Link>
              );
            })
          ) : (
            <p className="px-3 py-8 text-center text-xs text-muted">No matches.</p>
          )}
        </div>
      </div>
    </div>
  );
}
