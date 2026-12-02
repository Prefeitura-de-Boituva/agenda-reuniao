import { describe, it, expect } from "vitest";
import { ROOMS, ROOMS_TODAS } from "../rooms";
import { SALAS } from "../agendamentoOpcoes";
import { ROOM_COLORS } from "../room-colors";

describe("ROOMS_TODAS", () => {
  it("deriva a lista completa da mesma lista que a API valida", () => {
    expect(ROOMS_TODAS.map((room) => room.name)).toEqual([...SALAS]);
  });

  it("mantém os slugs usados pela UI e pela URL", () => {
    expect(ROOMS_TODAS.map((room) => room.id)).toEqual([
      "sala-azul",
      "sala-verde",
      "sala-amarela",
    ]);
  });

  it("dá a toda sala uma cor própria em vez de cair no fallback", () => {
    for (const room of ROOMS_TODAS) {
      expect(Object.keys(ROOM_COLORS)).toContain(room.id);
    }
  });
});

describe("ROOMS (salas acessíveis pela UI)", () => {
  it("é subconjunto de ROOMS_TODAS, preservando a ordem", () => {
    expect(ROOMS.map((room) => room.id)).toEqual(
      ROOMS_TODAS.map((room) => room.id).filter((id) =>
        ROOMS.some((room) => room.id === id)
      )
    );
    expect(ROOMS.length).toBeLessThanOrEqual(ROOMS_TODAS.length);
  });

  it("exclui a Sala Azul, pausada temporariamente pela UI", () => {
    expect(ROOMS.map((room) => room.id)).not.toContain("sala-azul");
    // A pausa é só de UI: o nome segue em SALAS para a API validar/agendamentos antigos resolverem.
    expect(SALAS).toContain("Sala Azul");
    expect(ROOMS_TODAS.map((room) => room.id)).toContain("sala-azul");
  });
});
