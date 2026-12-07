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
        "mx-auto w-full max-w-7xl flex-1 px-3.5 pt-4 pb-[calc(9.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:pb-8 lg:px-8",
        className
      )}
    >
      <div key={pathname} className="animate-page-enter">
        {children}
      </div>
    </main>
  );
}
