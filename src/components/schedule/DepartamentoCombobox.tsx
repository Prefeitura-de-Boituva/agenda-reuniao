"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check, ChevronDown, Clock, Search, X } from "lucide-react";
import { DEPARTAMENTOS } from "@/lib/agendamentoOpcoes";
import {
  buscarDepartamentos,
  separarSiglaENome,
  type DepartamentoEntry,
} from "@/lib/buscarDepartamentos";
import { Modal, ModalContent, ModalHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

const RECENT_STORAGE_KEY = "agenda-reuniao:departamentos-recentes";
const MAX_RECENTS = 3;

type Props = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  required?: boolean;
  id?: string;
  label?: string;
  ariaInvalid?: boolean;
};

function lerRecentes(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validos = new Set<string>(DEPARTAMENTOS);
    return parsed
      .filter((item): item is string => typeof item === "string" && validos.has(item))
      .slice(0, MAX_RECENTS);
  } catch {
    return [];
  }
}

function salvarRecente(departamento: string): string[] {
  const atual = lerRecentes();
  const proximo = [departamento, ...atual.filter((item) => item !== departamento)].slice(
    0,
    MAX_RECENTS
  );
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(proximo));
    } catch {
      // Modo privado ou storage indisponível: segue sem persistir.
    }
  }
  return proximo;
}

function DepartamentoLabel({
  entry,
  compact = false,
}: {
  entry: Pick<DepartamentoEntry, "sigla" | "nome" | "label">;
  compact?: boolean;
}) {
  if (!entry.sigla) {
    return <span className="break-words">{entry.nome}</span>;
  }

  return (
    <span className={cn("flex min-w-0 flex-1 flex-col gap-0.5", compact && "gap-0")}>
      <span className="inline-flex w-fit max-w-full items-center rounded bg-primary-50 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-primary-800 break-all">
        {entry.sigla}
      </span>
      <span className="break-words text-neutral-800">{entry.nome}</span>
    </span>
  );
}

interface VirtualizedListProps {
  items: readonly DepartamentoEntry[];
  listId: string;
  label: string;
  value: string;
  activeIndex: number;
  variant: "mobile" | "desktop";
  query: string;
  onChoose: (label: string) => void;
  onClearQuery?: () => void;
}

function VirtualizedDepartamentoList({
  items,
  listId,
  label,
  value,
  activeIndex,
  variant,
  query,
  onChoose,
  onClearQuery,
}: VirtualizedListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // eslint-disable-next-line react-hooks/incompatible-library -- TanStack Virtual expõe helpers imperativos não memoizáveis pelo React Compiler.
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => (variant === "mobile" ? 64 : 52),
    overscan: 6,
  });

  // Rola até o item ativo ao navegar pelo teclado ou abrir com item selecionado.
  useEffect(() => {
    if (items.length === 0) return;
    const bounded = Math.max(0, Math.min(activeIndex, items.length - 1));
    virtualizer.scrollToIndex(bounded, { align: "auto" });
  }, [activeIndex, items.length, virtualizer]);

  // Volta ao topo sempre que o filtro mudar.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [query]);

  if (items.length === 0) {
    if (variant === "mobile") {
      return (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-8 text-center text-caption text-neutral-600"
        >
          <span>Nenhum departamento encontrado para &ldquo;{query}&rdquo;.</span>
          {onClearQuery && (
            <button
              type="button"
              onClick={onClearQuery}
              className="min-h-10 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-caption font-medium text-neutral-700 active:bg-neutral-100"
            >
              Limpar busca
            </button>
          )}
        </div>
      );
    }

    return (
      <div
        role="status"
        className="absolute left-0 right-0 top-full z-50 mt-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-500 shadow-lg"
      >
        Nenhum departamento encontrado
      </div>
    );
  }

  const virtualItems = virtualizer.getVirtualItems();

  return (
    <div
      ref={scrollRef}
      tabIndex={0}
      className={cn(
        variant === "mobile"
          ? "min-h-0 flex-1 overflow-y-auto overscroll-y-contain focus-visible:outline-none"
          : "absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto overscroll-y-contain rounded-lg border border-neutral-300 bg-white py-1 shadow-lg focus-visible:outline-none"
      )}
    >
      <ul
        id={listId}
        role="listbox"
        aria-label={label}
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualItems.map((virtualItem) => {
          const entry = items[virtualItem.index];
          if (!entry) return null;
          const selected = entry.label === value;
          const isActive = virtualItem.index === activeIndex;

          return (
            <li
              key={virtualItem.key}
              id={`${listId}-${virtualItem.index}`}
              data-index={virtualItem.index}
              ref={virtualizer.measureElement}
              role="option"
              aria-selected={selected}
              onMouseDown={variant === "desktop" ? (e) => e.preventDefault() : undefined}
              onClick={() => onChoose(entry.label)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualItem.start}px)`,
              }}
              className={cn(
                variant === "mobile"
                  ? cn(
                      "flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-neutral-100 px-4 py-3 text-caption leading-snug active:bg-primary-50",
                      selected
                        ? "bg-primary-50 font-semibold text-primary-900"
                        : "text-neutral-900 hover:bg-neutral-50"
                    )
                  : cn(
                      "cursor-pointer border-b border-neutral-50 px-3 py-2 text-sm last:border-b-0",
                      isActive
                        ? "bg-primary-50 text-primary-900"
                        : "text-neutral-900 hover:bg-neutral-50"
                    )
              )}
            >
              <DepartamentoLabel entry={entry} compact={variant === "desktop"} />
              {variant === "mobile" && selected && (
                <Check className="size-4 shrink-0 text-primary-700" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function DepartamentoCombobox({
  value,
  onChange,
  onBlur,
  required = false,
  id,
  label = "Departamento",
  ariaInvalid,
}: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-options`;
  const rootRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);

  const [isMobile, setIsMobile] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recents, setRecents] = useState<string[]>([]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura de localStorage e matchMedia só existe no cliente após hidratação.
    setRecents(lerRecentes());
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const filtered = useMemo(() => buscarDepartamentos(query), [query]);

  // Fecha o dropdown desktop ao clicar fora.
  useEffect(() => {
    if (!open || isMobile) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        onBlur?.();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, isMobile, onBlur]);

  // No mobile, foca a barra de busca do sheet ao abrir.
  useEffect(() => {
    if (!open || !isMobile) return;
    const idTimeout = setTimeout(() => {
      mobileSearchRef.current?.focus();
    }, 60);
    return () => clearTimeout(idTimeout);
  }, [open, isMobile]);

  const choose = (option: string) => {
    onChange(option);
    setRecents(salvarRecente(option));
    setQuery("");
    setOpen(false);
    onBlur?.();
  };

  const closeSheet = () => {
    setOpen(false);
    setQuery("");
    onBlur?.();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      closeSheet();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (filtered.length) {
        setActiveIndex((index) =>
          event.key === "ArrowDown"
            ? (index + 1) % filtered.length
            : (index - 1 + filtered.length) % filtered.length
        );
      }
    }
    if (event.key === "Enter" && open && filtered[activeIndex]) {
      event.preventDefault();
      choose(filtered[activeIndex].label);
    }
  };

  // =========================================================================
  // MODO MOBILE (< 768px): Gatilho + Sheet dedicado com lista virtualizada
  // =========================================================================
  if (isMobile) {
    const showingRecents = query.trim() === "" && recents.length > 0;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-caption font-medium text-neutral-700">
          {label}
        </label>
        <button
          id={inputId}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => {
            setQuery("");
            const currentIdx = filtered.findIndex((item) => item.label === value);
            setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
            setOpen(true);
          }}
          className={cn(
            "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left text-base tap-feedback hover:border-neutral-400 active:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
            ariaInvalid ? "border-danger-400" : "border-neutral-300"
          )}
        >
          <span
            className={cn(
              "min-w-0 flex-1 line-clamp-2 leading-snug",
              value ? "text-neutral-900" : "text-neutral-500"
            )}
          >
            {value || "Selecionar departamento"}
          </span>
          <ChevronDown className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        </button>

        {/* Mantém validação semântica quando o formulário usa `required` nativo */}
        {required && (
          <input
            tabIndex={-1}
            aria-hidden="true"
            required
            readOnly
            value={value}
            className="sr-only"
          />
        )}

        <Modal open={open} onClose={closeSheet} fullHeightMobile>
          <ModalContent className="h-full">
            <ModalHeader>Selecionar {label}</ModalHeader>
            <div className="shrink-0 border-b border-neutral-100 bg-white px-4 py-3">
              <div className="relative flex items-center">
                <Search
                  className="pointer-events-none absolute left-3 size-5 text-neutral-400"
                  aria-hidden="true"
                />
                <input
                  ref={mobileSearchRef}
                  type="search"
                  role="combobox"
                  aria-label={label}
                  aria-autocomplete="list"
                  aria-expanded={open}
                  aria-controls={listId}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  value={query}
                  placeholder="Buscar por sigla ou nome (ex.: DTI, SAGEP, Saúde)..."
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={onKeyDown}
                  className="flex h-11 w-full rounded-lg border border-neutral-300 bg-neutral-50 pl-10 pr-11 text-base text-neutral-900 placeholder:text-neutral-500 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-100"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery("");
                      mobileSearchRef.current?.focus();
                    }}
                    aria-label="Limpar busca"
                    className="absolute right-0 flex size-11 items-center justify-center rounded-lg text-neutral-500 hover:text-neutral-800 active:bg-neutral-200"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-tiny text-neutral-600 tabular-nums">
                {filtered.length}{" "}
                {filtered.length === 1 ? "departamento encontrado" : "departamentos encontrados"}
              </p>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {showingRecents && (
                <div className="max-h-[40%] shrink-0 overflow-y-auto border-b border-neutral-200 bg-primary-50/40 px-4 py-2.5">
                  <p className="mb-1.5 flex items-center gap-1.5 text-tiny font-semibold text-primary-800">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Usados recentemente
                  </p>
                  <ul className="flex flex-col gap-1">
                    {recents.map((item) => {
                      const parts = separarSiglaENome(item);
                      return (
                        <li key={`recent-${item}`}>
                          <button
                            type="button"
                            onClick={() => choose(item)}
                            className="flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border border-primary-100 bg-white px-3 py-2 text-left text-caption font-medium text-neutral-900 tap-feedback active:bg-primary-50"
                          >
                            <DepartamentoLabel entry={{ ...parts, label: item }} />
                            {item === value && (
                              <Check
                                className="size-4 shrink-0 text-primary-700"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {open && (
                <VirtualizedDepartamentoList
                  items={filtered}
                  listId={listId}
                  label={label}
                  value={value}
                  activeIndex={activeIndex}
                  variant="mobile"
                  query={query}
                  onChoose={choose}
                  onClearQuery={() => {
                    setQuery("");
                    mobileSearchRef.current?.focus();
                  }}
                />
              )}
            </div>
          </ModalContent>
        </Modal>
      </div>
    );
  }

  // =========================================================================
  // MODO DESKTOP (md+): Combobox inline virtualizado com busca por sigla/nome
  // =========================================================================
  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-caption font-medium text-neutral-700">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={inputId}
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={ariaInvalid}
          aria-activedescendant={
            open && filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined
          }
          autoComplete="off"
          required={required}
          value={open ? query : value}
          placeholder={value || "Buscar por sigla ou nome (ex.: DTI, SAGEP, Saúde)"}
          onFocus={() => {
            setQuery("");
            setActiveIndex(
              Math.max(
                0,
                filtered.findIndex((item) => item.label === value)
              )
            );
            setOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            setOpen(true);
          }}
          onBlur={(event) => {
            if (!rootRef.current?.contains(event.relatedTarget as Node | null)) {
              setOpen(false);
              setQuery("");
              onBlur?.();
            }
          }}
          onKeyDown={onKeyDown}
          className={cn(
            "flex h-10 w-full rounded-lg border bg-white px-3 pr-9 text-base text-neutral-900 placeholder:text-neutral-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary-100",
            ariaInvalid ? "border-danger-400" : "border-neutral-300"
          )}
        />
        {(open ? query : value) && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Limpar departamento"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              if (open && query) {
                setQuery("");
              } else {
                onChange("");
                setQuery("");
              }
            }}
            className="absolute right-1.5 flex size-7 items-center justify-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <VirtualizedDepartamentoList
          items={filtered}
          listId={listId}
          label={label}
          value={value}
          activeIndex={activeIndex}
          variant="desktop"
          query={query}
          onChoose={choose}
        />
      )}
    </div>
  );
}
