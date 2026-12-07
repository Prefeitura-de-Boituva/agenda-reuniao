"use client";

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import FocusLock from "react-focus-lock";

const EXIT_DURATION_MS = 180;

interface ModalContextValue {
  onClose: () => void;
  titleId: string;
}

const ModalContext = createContext<ModalContextValue>({
  onClose: () => {},
  titleId: "modal-title",
});

function useModal() {
  return useContext(ModalContext);
}

export interface ModalProps {
  open?: boolean;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  /** Em mobile, abre quase em tela cheia (ex.: seletor pesquisável com muitos itens). */
  fullHeightMobile?: boolean;
}

export function Modal({
  open = false,
  onClose = () => {},
  children,
  className,
  fullHeightMobile = false,
}: ModalProps) {
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titleId = useId();
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  const clearExitTimer = useCallback(() => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  // Sincroniza montagem e animação de saída quando `open` muda externamente.
  useEffect(() => {
    if (open) {
      clearExitTimer();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- coordena montagem da animação de entrada/saída do overlay.
      setRendered(true);
      setClosing(false);
    } else if (rendered) {
      setClosing(true);
      clearExitTimer();
      exitTimerRef.current = setTimeout(() => {
        setRendered(false);
        setClosing(false);
      }, EXIT_DURATION_MS);
    }
  }, [open, rendered, clearExitTimer]);

  useEffect(() => clearExitTimer, [clearExitTimer]);

  // Fechamento disparado de dentro do Modal (X, backdrop, Escape): anima a saída antes de desmontar.
  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    clearExitTimer();
    exitTimerRef.current = setTimeout(() => {
      onClose();
      setRendered(false);
      setClosing(false);
    }, EXIT_DURATION_MS);
  }, [closing, clearExitTimer, onClose]);

  useEffect(() => {
    if (rendered && !closing) {
      previousActiveElement.current = document.activeElement as HTMLElement;
    } else if (!rendered && previousActiveElement.current) {
      previousActiveElement.current.focus();
      previousActiveElement.current = null;
    }
  }, [rendered, closing]);

  // Trava o scroll do fundo e fecha no Escape enquanto o sheet/modal estiver montado.
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        requestClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [rendered, requestClose]);

  if (!rendered) return null;

  return (
    <ModalContext.Provider value={{ onClose: requestClose, titleId }}>
      {createPortal(
        <div
          className={cn(
            "fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4",
            closing && "pointer-events-none"
          )}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <div
            className={cn(
              "absolute inset-0 bg-neutral-900/50 backdrop-blur-[2px]",
              closing ? "animate-fade-out" : "animate-fade-in"
            )}
            onClick={requestClose}
            aria-hidden="true"
          />
          <FocusLock
            returnFocus
            className={cn(
              "relative z-10 flex w-full max-w-full flex-col sm:max-w-lg",
              fullHeightMobile
                ? "h-[92dvh] sm:h-auto sm:max-h-[85dvh]"
                : "max-h-[92dvh] sm:max-h-[90dvh]",
              className
            )}
          >
            <div
              className={cn(
                "flex w-full flex-col overflow-hidden",
                closing ? "animate-sheet-down" : "animate-sheet-up",
                fullHeightMobile ? "h-full" : "max-h-[92dvh] sm:max-h-[90dvh]"
              )}
              data-modal-focusable
            >
              {children}
            </div>
          </FocusLock>
        </div>,
        document.body
      )}
    </ModalContext.Provider>
  );
}

export interface ModalContentProps {
  children: ReactNode;
  className?: string;
}

export const ModalContent = forwardRef<HTMLDivElement, ModalContentProps>(
  ({ children, className }, ref) => (
    <div
      ref={ref}
      className={cn(
        "flex max-h-full w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-modal sm:rounded-xl",
        className
      )}
    >
      {/* Indicador visual de Bottom Sheet no mobile */}
      <div className="flex shrink-0 justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
        <span className="h-1 w-10 rounded-full bg-neutral-300" />
      </div>
      {children}
    </div>
  )
);

ModalContent.displayName = "ModalContent";

export interface ModalHeaderProps {
  children: ReactNode;
  className?: string;
}

export function ModalHeader({ children, className }: ModalHeaderProps) {
  const { onClose, titleId } = useModal();

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-between gap-3 border-b border-neutral-100 px-4 pt-1 pb-3 sm:px-6 sm:pt-5 sm:pb-4",
        className
      )}
    >
      <h2 id={titleId} className="text-h4 sm:text-h3 font-semibold text-neutral-900 leading-snug">
        {children}
      </h2>
      <button
        type="button"
        onClick={onClose}
        className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-700 active:bg-neutral-200 tap-feedback focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:outline-none"
        aria-label="Fechar"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </div>
  );
}

export interface ModalBodyProps {
  children: ReactNode;
  className?: string;
}

export function ModalBody({ children, className }: ModalBodyProps) {
  return (
    <div
      className={cn(
        "flex-1 overflow-y-auto overscroll-contain px-4 py-4 text-body text-neutral-700 sm:px-6 sm:py-5",
        className
      )}
    >
      {children}
    </div>
  );
}

export interface ModalFooterProps {
  children: ReactNode;
  className?: string;
}

export function ModalFooter({ children, className }: ModalFooterProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 border-t border-neutral-100 bg-white px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-end sm:gap-3 sm:px-6 sm:py-4",
        className
      )}
    >
      {children}
    </div>
  );
}
