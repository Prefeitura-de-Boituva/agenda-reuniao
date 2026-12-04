"use client";

import { forwardRef, useEffect, useId, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ComboboxProps {
  label?: string;
  /** Valor selecionado (string exata de `options`). */
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  /** Texto exibido no campo quando aberto e vazio; padrão: placeholder de busca. */
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}

/**
 * Compara sem maiúsculas/minúsculas e sem acentos, para que "educacao" encontre
 * "Educação" e "seguranca" encontre "Segurança".
 */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Lista suspensa pesquisável (combobox) — substitui o `select` nativo quando a
 * lista é longa. Mantém navegação por teclado (setas/Enter/Esc), `role` ARIA de
 * combobox+listbox e filtro por texto. Fechamento ao clicar fora.
 */
export const Combobox = forwardRef<HTMLInputElement, ComboboxProps>(
  function Combobox(
    {
      label,
      value,
      options,
      onChange,
      id,
      placeholder = "Selecione",
      searchPlaceholder = "Buscar…",
      emptyMessage = "Nenhum resultado",
      disabled,
      required,
      className,
    },
    ref
  ) {
    const autoId = useId();
    const inputId = id ?? autoId;
    const listboxId = `${inputId}-listbox`;
    const rootRef = useRef<HTMLDivElement>(null);

    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [activeIndex, setActiveIndex] = useState(-1);

    const filtered = useMemo(() => {
      const q = normalizar(query.trim());
      if (!q) return [...options];
      return options.filter((op) => normalizar(op).includes(q));
    }, [options, query]);

    const close = () => {
      setOpen(false);
      setQuery("");
      setActiveIndex(-1);
    };

    const select = (opt: string) => {
      onChange(opt);
      close();
    };

    const openList = () => {
      if (disabled) return;
      setOpen(true);
      setActiveIndex(options.indexOf(value));
    };

    // Fecha ao clicar fora do componente.
    useEffect(() => {
      if (!open) return;
      const onPointerDown = (event: MouseEvent) => {
        if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
          close();
        }
      };
      document.addEventListener("mousedown", onPointerDown);
      return () => document.removeEventListener("mousedown", onPointerDown);
    }, [open]);

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!open) {
          openList();
          return;
        }
        if (filtered.length === 0) return;
        setActiveIndex((prev) => {
          const next = event.key === "ArrowDown" ? prev + 1 : prev - 1;
          return (next + filtered.length) % filtered.length;
        });
        return;
      }
      if (event.key === "Enter") {
        if (open && activeIndex >= 0 && activeIndex < filtered.length) {
          event.preventDefault();
          select(filtered[activeIndex]);
        }
        return;
      }
      if (event.key === "Escape" && open) {
        event.preventDefault();
        close();
      }
    };

    const activeDescendant =
      open && activeIndex >= 0 && filtered[activeIndex]
        ? `${inputId}-option-${activeIndex}`
        : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={inputId} className="text-caption font-medium text-neutral-700">
            {label}
          </label>
        )}
        <div ref={rootRef} className="relative">
          <input
            ref={ref}
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={activeDescendant}
            aria-label={label ? undefined : placeholder}
            autoComplete="off"
            disabled={disabled}
            required={required}
            className={cn(
              "flex h-10 w-full rounded-lg border bg-white px-3 pr-9 text-body text-neutral-900",
              "placeholder:text-neutral-400 transition-colors duration-150",
              "focus:outline-none focus:ring-2 focus:ring-offset-0",
              "disabled:cursor-not-allowed disabled:opacity-50",
              open
                ? "border-primary focus:ring-primary-100"
                : "border-neutral-300 focus:border-primary focus:ring-primary-100",
              className
            )}
            // Aberto: mostra a busca do usuário (vazia até digitar). Fechado:
            // mostra o valor selecionado.
            value={open ? query : value}
            placeholder={open ? value || searchPlaceholder : value || placeholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(-1);
              if (!open) setOpen(true);
            }}
            onFocus={() => {
              if (!open) openList();
            }}
            onKeyDown={onKeyDown}
          />
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-neutral-500 transition-transform",
              open && "rotate-180"
            )}
          />
          {open && (
            <ul
              id={listboxId}
              role="listbox"
              aria-label={label ?? placeholder}
              className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-card"
            >
              {filtered.length === 0 && (
                <li className="px-3 py-2 text-caption text-neutral-500">{emptyMessage}</li>
              )}
              {filtered.map((opt, index) => {
                const selected = opt === value;
                return (
                  <li
                    key={opt}
                    id={`${inputId}-option-${index}`}
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => {
                      // Evita que o input perca o foco antes do clique registrar.
                      event.preventDefault();
                      select(opt);
                    }}
                    className={cn(
                      "cursor-pointer px-3 py-2 text-body",
                      index === activeIndex
                        ? "bg-primary-50 text-primary-800"
                        : "text-neutral-800",
                      selected && "font-medium"
                    )}
                  >
                    {opt}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    );
  }
);
