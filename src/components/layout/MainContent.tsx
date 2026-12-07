"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export interface MainContentProps {
  children: ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  const pathname = usePathname();

  return (
    <main
      className={cn(
        "mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col overflow-hidden px-3.5 pt-3 pb-[calc(4.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 md:block md:overflow-visible md:pb-8 lg:px-8",
        className
      )}
    >
      <div
        key={pathname}
        className="flex min-h-0 flex-1 flex-col animate-page-enter md:block"
      >
        {children}
      </div>
    </main>
  );
}
