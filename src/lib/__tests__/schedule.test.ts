import { describe, expect, it } from "vitest";
import {
  CLOSING_HOUR,
  OPENING_HOUR,
  SLOT_MINUTES,
  buildMobileTimelineItems,
  findBookingConflict,
  formatDuration,
  generateTimeSlots,
  getBookingStatus,
  getErroAlmocoSalaVerde,
} from "@/lib/schedule";
import { isSlotValido, timeToMinutes } from "@/lib/validations";
import type { Booking } from "@/types/schedule";

const slots = generateTimeSlots();

describe("generateTimeSlots", () => {
  it("gera 18 slots por dia (2 por hora, das 08:00 às 16:30)", () => {
    const horas = CLOSING_HOUR - OPENING_HOUR;
    expect(slots).toHaveLength(horas * (60 / SLOT_MINUTES));
    expect(slots).toHaveLength(18);
  });

  it("começa em 08:00 e o último slot começa em 16:30", () => {
    expect(slots[0].startTime).toBe("08:00");
    expect(slots[slots.length - 1].startTime).toBe("16:30");
  });

  it("fecha o último slot em 17:00, sem transbordar o expediente", () => {
    expect(slots[slots.length - 1].endTime).toBe("17:00");
  });

  it("dura exatamente SLOT_MINUTES em todos os slots", () => {
    for (const slot of slots) {
      expect(timeToMinutes(slot.endTime) - timeToMinutes(slot.startTime)).toBe(
        SLOT_MINUTES
      );
    }
  });

  it("mantém slots contíguos: o fim de um é o início do próximo", () => {
    for (let i = 0; i < slots.length - 1; i++) {
      expect(slots[i].endTime).toBe(slots[i + 1].startTime);
    }
  });

  it("não produz nenhum slot fora da janela 08:00–17:00", () => {
    for (const slot of slots) {
      expect(timeToMinutes(slot.startTime)).toBeGreaterThanOrEqual(
        timeToMinutes("08:00")
      );
      expect(timeToMinutes(slot.endTime)).toBeLessThanOrEqual(
        timeToMinutes("17:00")
      );
    }
  });

  /**
   * Regressão do hack do `:59`: o slot das `:30` terminava em `:59` (29
   * minutos) e obrigava `MIN_DURATION_MINUTES` a valer 29. Com a grade limpa,
   * todo slot isolado precisa passar em `isSlotValido` — caso contrário o
   * formulário de edição (`ScheduleGrid` → `BookingFormModal`, que bloqueia o
   * submit quando `isSlotValido` é falso) impediria encurtar uma reserva para
   * um único bloco iniciado em `:30`.
   */
  it("faz todo slot isolado passar em isSlotValido", () => {
    for (const slot of slots) {
      expect(isSlotValido(slot.startTime, slot.endTime)).toBe(true);
    }
  });
});

describe("getBookingStatus com a grade de 30 minutos", () => {
  const booking: Booking = {
    id: "b1",
    roomId: "sala-azul",
    date: "2026-09-30",
    name: "Reunião",
    department: "TI",
    startTime: "10:00",
    endTime: "10:30",
  };
  const bookings = [booking];

  it("marca como ocupado o slot exatamente correspondente", () => {
    expect(getBookingStatus("2026-09-30", "10:00", "10:30", bookings).status).toBe(
      "booked"
    );
  });

  it("marca como disponível o slot seguinte, apesar de começar no mesmo minuto", () => {
    expect(
      getBookingStatus("2026-09-30", "10:30", "11:00", bookings).status
    ).toBe("available");
  });

  it("marca como disponível o slot anterior", () => {
    expect(
      getBookingStatus("2026-09-30", "09:30", "10:00", bookings).status
    ).toBe("available");
  });
});

describe("findBookingConflict", () => {
  const booking: Booking = {
    id: "b1",
    roomId: "sala-azul",
    date: "2026-09-30",
    name: "Reunião",
    department: "TI",
    startTime: "10:00",
    endTime: "11:00",
  };
  const bookings = [booking];

  it("devolve undefined quando não há agendamentos", () => {
    expect(findBookingConflict("10:00", "10:30", [])).toBeUndefined();
  });

  it("detecta sobreposição exata", () => {
    expect(findBookingConflict("10:00", "11:00", bookings)).toBe(booking);
  });

  it("detecta candidato contido no agendamento", () => {
    expect(findBookingConflict("10:30", "11:00", bookings)).toBe(booking);
  });

  it("detecta candidato que engloba o agendamento", () => {
    expect(findBookingConflict("09:00", "12:00", bookings)).toBe(booking);
  });

  it("detecta sobreposição parcial no início e no fim", () => {
    expect(findBookingConflict("09:30", "10:30", bookings)).toBe(booking);
    expect(findBookingConflict("10:30", "11:30", bookings)).toBe(booking);
  });

  it("não conflita com blocos adjacentes", () => {
    expect(findBookingConflict("09:30", "10:00", bookings)).toBeUndefined();
    expect(findBookingConflict("11:00", "11:30", bookings)).toBeUndefined();
  });

  it("ignora o próprio agendamento em edições (ignoreId)", () => {
    expect(findBookingConflict("10:00", "11:00", bookings, "b1")).toBeUndefined();
    expect(findBookingConflict("10:00", "11:00", bookings, "outro-id")).toBe(booking);
  });

  it("devolve o primeiro agendamento conflitante", () => {
    const outro: Booking = { ...booking, id: "b2", startTime: "10:30", endTime: "12:00" };
    expect(findBookingConflict("10:00", "12:00", [outro, booking])).toBe(outro);
  });
});

describe("getErroAlmocoSalaVerde (#86)", () => {
  const MSG =
    "Indisponível para agendamento: a Sala Verde não está disponível entre 11h e 14h devido ao horário de almoço.";

  it.each([
    ["11:30", "12:00"],
    ["10:30", "12:00"],
    ["13:00", "14:30"],
    ["11:00", "11:30"],
    ["10:00", "16:00"],
  ])("bloqueia a Sala Verde %s–%s", (inicio, fim) => {
    expect(getErroAlmocoSalaVerde("Sala Verde", inicio, fim)).toBe(MSG);
  });

  it.each([
    ["10:30", "11:00"],
    ["08:00", "11:00"],
    ["14:00", "14:30"],
    ["14:00", "16:00"],
  ])("permite a Sala Verde %s–%s (limite exato do almoço)", (inicio, fim) => {
    expect(getErroAlmocoSalaVerde("Sala Verde", inicio, fim)).toBeNull();
  });

  it.each(["Sala Azul", "Sala Amarela"])("não se aplica à %s", (sala) => {
    expect(getErroAlmocoSalaVerde(sala, "12:00", "13:00")).toBeNull();
  });
});

describe("formatDuration", () => {
  it("formata durações em minutos e horas", () => {
    expect(formatDuration(30)).toBe("30 min");
    expect(formatDuration(60)).toBe("1h");
    expect(formatDuration(90)).toBe("1h30");
    expect(formatDuration(120)).toBe("2h");
  });
});

describe("buildMobileTimelineItems", () => {
  it("agrupa reservas multi-slot em 1 bloco contínuo e consolida o almoço da Sala Verde", () => {
    const reserva: Booking = {
      id: "b-longa",
      roomId: "sala-verde",
      date: "2026-12-08",
      name: "Planejamento",
      department: "SGPE - Secretaria Municipal de Governo e Planejamento Estratégico",
      startTime: "09:00",
      endTime: "11:00",
    };

    const daySlots = slots.map((s) => ({
      ...s,
      ...getBookingStatus("2026-12-08", s.startTime, s.endTime, [reserva]),
    }));

    const items = buildMobileTimelineItems("Sala Verde", daySlots);

    const bookedItems = items.filter((i) => i.kind === "booked");
    expect(bookedItems).toHaveLength(1);
    expect(bookedItems[0]).toMatchObject({
      startTime: "09:00",
      endTime: "11:00",
      durationMinutes: 120,
    });

    const lunchItems = items.filter((i) => i.kind === "lunch");
    expect(lunchItems).toHaveLength(1);
    expect(lunchItems[0]).toMatchObject({
      startTime: "11:00",
      endTime: "14:00",
    });

    // 08:00, 08:30 (2) + 14:00..16:30 (6) = 8 slots disponíveis
    const availableItems = items.filter((i) => i.kind === "available");
    expect(availableItems).toHaveLength(8);
  });

  it("não cria bloco de almoço na Sala Amarela", () => {
    const daySlots = slots.map((s) => ({
      ...s,
      status: "available" as const,
    }));

    const items = buildMobileTimelineItems("Sala Amarela", daySlots);
    expect(items.filter((i) => i.kind === "lunch")).toHaveLength(0);
    expect(items.filter((i) => i.kind === "available")).toHaveLength(18);
  });
});
