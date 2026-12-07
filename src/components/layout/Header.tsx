"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface HeaderProps {
  className?: string;
}

const NAV_LINKS = [
  { href: "/", label: "Início" },
  { href: "/grade", label: "Grade de Horários" },
];

export function Header({ className }: HeaderProps) {
  const pathname = usePathname();

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 shrink-0 border-b border-primary-950 bg-primary-800 text-white",
        className
      )}
    >
      <div className="mx-auto flex h-12 sm:h-14 max-w-7xl items-center justify-between px-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex min-h-11 items-center gap-2 font-semibold text-white focus-visible:rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
        >
          <Image
            src="/logo-azul.png"
            alt=""
            width={27}
            height={24}
            className="h-6 w-auto shrink-0"
          />
          <span className="text-body hidden min-[360px]:inline">Agenda de Reuniões</span>
          <span className="text-body min-[360px]:hidden">Agenda</span>
        </Link>

        <nav
          className="hidden h-full items-stretch gap-1 md:flex"
          aria-label="Navegação principal"
        >
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={cn(
                "flex items-center px-3 text-caption font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:outline-none",
                isActive(link.href)
                  ? "border-b-2 border-white text-white"
                  : "border-b-2 border-transparent text-primary-100 hover:text-white"
              )}
              aria-current={isActive(link.href) ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
