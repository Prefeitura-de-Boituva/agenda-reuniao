"use client";

import { useSyncExternalStore } from "react";
import { toISODate } from "./schedule";

const subscribe = () => () => {};
const getSnapshot = () => toISODate(new Date());
// "" no servidor/pré-render: a data do build jamais chega ao HTML estático (#83).
const getServerSnapshot = () => "";

/** Hoje no fuso da agenda, calculado apenas no navegador. */
export function useHojeAgenda(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
