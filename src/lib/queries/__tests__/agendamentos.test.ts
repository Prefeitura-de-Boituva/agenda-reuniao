import { describe, it, expect } from "vitest";
import type { Booking } from "@/types/schedule";
import {
  agendamentosKeys,
  removeBookingFromList,
  roomDateQueryOptions,
  upsertBookingInList,
} from "../agendamentos";

const b1: Booking = {
  id: "1",
  roomId: "sala-verde",
  date: "2026-12-10",
  name: "Primeira",
  department: "DTI",
  startTime: "09:00",
  endTime: "10:00",
};

const b2: Booking = {
  id: "2",
  roomId: "sala-verde",
  date: "2026-12-10",
  name: "Segunda",
  department: "SAGEP",
  startTime: "14:00",
  endTime: "15:00",
};

describe("agendamentosKeys & roomDateQueryOptions", () => {
  it("gera chaves hierárquicas consistentes por sala e data", () => {
    expect(agendamentosKeys.all).toEqual(["agendamentos"]);
    expect(agendamentosKeys.byRoom("sala-verde")).toEqual(["agendamentos", "sala-verde"]);
    expect(agendamentosKeys.byRoomDate("sala-verde", "2026-12-10")).toEqual([
      "agendamentos",
      "sala-verde",
      "2026-12-10",
    ]);
  });

  it("habilita a query apenas quando roomId e date estão preenchidos", () => {
    expect(roomDateQueryOptions("sala-verde", "2026-12-10").enabled).toBe(true);
    expect(roomDateQueryOptions("", "2026-12-10").enabled).toBe(false);
    expect(roomDateQueryOptions("sala-verde", "").enabled).toBe(false);
  });
});

describe("upsertBookingInList", () => {
  it("insere novo agendamento mantendo ordenação por startTime", () => {
    const cedo: Booking = { ...b1, id: "0", startTime: "08:00", endTime: "08:30" };
    expect(upsertBookingInList([b2, b1], cedo).map((b) => b.id)).toEqual(["0", "1", "2"]);
  });

  it("substitui agendamento existente com mesmo id e reordena", () => {
    const editado: Booking = { ...b1, startTime: "15:30", endTime: "16:30", name: "Editada" };
    const result = upsertBookingInList([b1, b2], editado);
    expect(result).toHaveLength(2);
    expect(result.map((b) => b.id)).toEqual(["2", "1"]);
    expect(result[1].name).toBe("Editada");
  });

  it("trata cache ainda indefinido", () => {
    expect(upsertBookingInList(undefined, b1)).toEqual([b1]);
  });
});

describe("removeBookingFromList", () => {
  it("remove o item pelo id sem alterar os demais", () => {
    expect(removeBookingFromList([b1, b2], "1")).toEqual([b2]);
  });

  it("retorna lista vazia quando o cache está indefinido", () => {
    expect(removeBookingFromList(undefined, "1")).toEqual([]);
  });
});
