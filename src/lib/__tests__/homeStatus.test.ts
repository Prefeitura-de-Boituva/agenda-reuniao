import { describe, expect, it } from "vitest";
import {
  getAvailableStartSlots,
  getProximosDiasUteis,
  getRoomLiveStatus,
} from "../homeStatus";
import type { Booking } from "@/types/schedule";

// 2026-12-07 é segunda-feira em America/Sao_Paulo (-03:00).
const agora = (isoDate: string, hhmm: string) => new Date(`${isoDate}T${hhmm}:00-03:00`);

describe("getProximosDiasUteis", () => {
  it("retorna 5 dias úteis consecutivos a partir de segunda-feira", () => {
    expect(getProximosDiasUteis("2026-12-07", 5)).toEqual([
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
    ]);
  });

  it("pula sábado e domingo quando a data base cai no fim de semana ou quinta", () => {
    expect(getProximosDiasUteis("2026-12-10", 5)).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
    expect(getProximosDiasUteis("2026-12-12", 3)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
    ]);
  });
});

describe("getAvailableStartSlots", () => {
  const reserva: Booking = {
    id: "b1",
    roomId: "sala-verde",
    date: "2026-12-08",
    name: "Reunião",
    department: "SGPE-DTI - Departamento de Tecnologia da Informação",
    startTime: "09:00",
    endTime: "10:00",
  };

  it("exclui horários ocupados e almoço (11h–14h) na Sala Verde em dia futuro", () => {
    const slots = getAvailableStartSlots(
      "Sala Verde",
      "2026-12-08",
      [reserva],
      agora("2026-12-07", "10:00")
    );
    const starts = slots.map((s) => s.startTime);
    expect(starts).not.toContain("09:00");
    expect(starts).not.toContain("09:30");
    expect(starts).not.toContain("11:00");
    expect(starts).not.toContain("13:30");
    expect(starts).toContain("08:00");
    expect(starts).toContain("10:00");
    expect(starts).toContain("14:00");
    // 18 total - 6 almoço - 2 ocupados = 10
    expect(slots).toHaveLength(10);
  });

  it("não exclui 11h–14h na Sala Amarela", () => {
    const slots = getAvailableStartSlots(
      "Sala Amarela",
      "2026-12-08",
      [],
      agora("2026-12-07", "10:00")
    );
    expect(slots).toHaveLength(18);
  });

  it("exclui horários já passados no dia atual", () => {
    const slots = getAvailableStartSlots(
      "Sala Amarela",
      "2026-12-07",
      [],
      agora("2026-12-07", "15:10")
    );
    expect(slots.map((s) => s.startTime)).toEqual(["15:30", "16:00", "16:30"]);
  });
});

describe("getRoomLiveStatus", () => {
  const reservaAtual: Booking = {
    id: "b-agora",
    roomId: "sala-verde",
    date: "2026-12-07",
    name: "Alinhamento",
    department: "GP - Gabinete do Prefeito",
    startTime: "09:30",
    endTime: "10:30",
  };

  it("marca ocupada quando há reunião em andamento e retorna currentBookingId", () => {
    const status = getRoomLiveStatus(
      "Sala Verde",
      "2026-12-07",
      [reservaAtual],
      agora("2026-12-07", "10:00")
    );
    expect(status.kind).toBe("ocupada");
    expect(status.label).toBe("Ocupada até 10:30");
    expect(status.currentBookingId).toBe("b-agora");
    expect(status.nextAvailableSlot).toBe("10:30");
  });

  it("marca almoço na Sala Verde entre 11h e 14h", () => {
    const status = getRoomLiveStatus(
      "Sala Verde",
      "2026-12-07",
      [],
      agora("2026-12-07", "12:15")
    );
    expect(status.kind).toBe("almoco");
    expect(status.label).toBe("Almoço até 14:00");
    expect(status.nextAvailableSlot).toBe("14:00");
  });

  it("marca livre agora com limite correto até a próxima reserva", () => {
    const status = getRoomLiveStatus(
      "Sala Verde",
      "2026-12-07",
      [reservaAtual],
      agora("2026-12-07", "08:45")
    );
    expect(status.kind).toBe("livre");
    expect(status.label).toBe("Livre agora");
    expect(status.detail).toContain("09:30");
    expect(status.nextAvailableSlot).toBe("09:00");
  });

  it("marca expediente encerrado após 17:00", () => {
    const status = getRoomLiveStatus(
      "Sala Amarela",
      "2026-12-07",
      [],
      agora("2026-12-07", "17:30")
    );
    expect(status.kind).toBe("encerrado");
    expect(status.availableCount).toBe(0);
  });

  it("mostra resumo de vagas disponíveis para dias futuros", () => {
    const status = getRoomLiveStatus(
      "Sala Amarela",
      "2026-12-08",
      [],
      agora("2026-12-07", "10:00")
    );
    expect(status.kind).toBe("futuro");
    expect(status.label).toBe("18 livres");
    expect(status.nextAvailableSlot).toBe("08:00");
  });
});
