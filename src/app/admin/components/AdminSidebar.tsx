"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Inbox,
  Calculator,
  Gauge,
  Radar,
  FolderKanban,
  DollarSign,
  Settings,
  ChartLine,
} from "lucide-react";

const NAV = [
  { href: "/admin", label: "Обзор", icon: LayoutDashboard, exact: true },
  { href: "/admin/leads", label: "Заявки", icon: Inbox },
  { href: "/admin/estimates", label: "Сметы и КП", icon: Calculator },
  { href: "/admin/audits", label: "Аудиты сайтов", icon: Gauge },
  { href: "/admin/radar", label: "Радар (лиды)", icon: Radar },
  { href: "/admin/instagram", label: "Instagram", icon: ChartLine },
  { href: "/admin/projects", label: "Проекты", icon: FolderKanban },
  { href: "/admin/pricing", label: "Прайс", icon: DollarSign },
  { href: "/admin/settings", label: "Настройки", icon: Settings },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");

  return (
    <aside className="flex w-full shrink-0 flex-col bg-[#1a2238] md:w-60 text-white">
      <div className="px-5 py-4 md:py-6">
        <Link href="/admin" className="font-display text-lg font-semibold tracking-wide">
          skyline<span className="text-apricot">.</span>digital
        </Link>
        <div className="mt-1 text-xs text-white/40">Админка</div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-1 md:flex-col md:space-y-1 md:overflow-visible md:pb-0">
        {NAV.map(({ href, label, icon: Icon, exact }) => (
          <Link
            key={href}
            href={href}
            className={`flex shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm transition-colors ${
              isActive(href, exact)
                ? "bg-apricot/20 font-medium text-apricot"
                : "text-white/70 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon size={18} />
            {label}
          </Link>
        ))}
      </nav>
      <div className="hidden border-t border-white/10 px-5 py-4 text-xs text-white/40 md:block">
        Skyline Digital · Ташкент
      </div>
    </aside>
  );
}
