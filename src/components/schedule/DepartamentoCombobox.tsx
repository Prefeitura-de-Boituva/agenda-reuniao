"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DEPARTAMENTOS } from "@/lib/agendamentoOpcoes";

type Props = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  id?: string;
  label?: string;
};

export function DepartamentoCombobox({
  value,
  onChange,
  required = false,
  id,
  label = "Departamento",
}: Props) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listId = `${inputId}-options`;
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("pt-BR");
    return DEPARTAMENTOS.filter((item) =>
      item.toLocaleLowerCase("pt-BR").includes(normalized)
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const choose = (option: string) => {
    onChange(option);
    setQuery("");
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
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
      choose(filtered[activeIndex]);
    }
  };

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-caption font-medium text-neutral-700">
        {label}
      </label>
      <input
        id={inputId}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && filtered[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        autoComplete="off"
        required={required}
        value={open ? query : value}
        placeholder={value || "Selecione ou pesquise"}
        onFocus={() => {
          setQuery("");
          setActiveIndex(Math.max(0, DEPARTAMENTOS.indexOf(value as (typeof DEPARTAMENTOS)[number])));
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
          }
        }}
        onKeyDown={onKeyDown}
        className="flex h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 text-body text-neutral-900 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary-100"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-auto rounded-lg border border-neutral-300 bg-white py-1 shadow-lg"
        >
          {filtered.length ? filtered.map((option, index) => (
            <li
              id={`${listId}-${index}`}
              key={option}
              role="option"
              aria-selected={option === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option)}
              className={`cursor-pointer px-3 py-2 text-sm ${index === activeIndex ? "bg-primary-50 text-primary-900" : "text-neutral-900"}`}
            >
              {option}
            </li>
          )) : (
            <li role="status" className="px-3 py-2 text-sm text-neutral-500">
              Nenhum departamento encontrado
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
