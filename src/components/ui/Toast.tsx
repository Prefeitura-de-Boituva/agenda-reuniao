"use client";

import { createPortal } from "react-dom";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface ToastProps {
  show: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  autoHideMs?: number;
}

export function Toast({ show, onClose, children, className, autoHideMs = 3000 }: ToastProps) {
  const [domReady, setDomReady] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- o portal só pode ser renderizado no cliente
  useEffect(() => setDomReady(true), []);

  useEffect(() => {
    if (!show || autoHideMs <= 0) return;
    const id = setTimeout(onClose, autoHideMs);
    return () => clearTimeout(id);
  }, [show, autoHideMs, onClose]);

  if (!show || !domReady) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      onClick={onClose}
      className={cn(
        "fixed inset-x-4 top-[3.5rem] z-50 flex items-center gap-2.5 rounded-xl border border-success-200 bg-white px-4 py-3 shadow-modal animate-sheet-up tap-feedback sm:inset-x-auto sm:right-4 sm:top-4 sm:max-w-sm",
        className
      )}
    >
      <CheckCircle2 className="size-5 shrink-0 text-success-600" aria-hidden="true" />
      <span className="text-caption sm:text-body font-medium text-neutral-900">{children}</span>
    </div>,
    document.body
  );
}

Toast.displayName = "Toast";