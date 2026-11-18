import { describe, expect, it } from "vitest";

import { aMinutos, esFechaReal, formatoHora, rangosSeSolapan } from "@/lib/utils/horario";

describe("esFechaReal", () => {
  it("accepts real calendar dates", () => {
    expect(esFechaReal("2024-02-29")).toBe(true); // leap year
    expect(esFechaReal("2026-01-02")).toBe(true);
  });

  it("rejects overflow days that Date.parse silently rolls over", () => {
    expect(esFechaReal("2024-02-31")).toBe(false);
    expect(esFechaReal("2026-02-29")).toBe(false); // 2026 is not a leap year
    expect(esFechaReal("2026-13-01")).toBe(false);
  });

  it("rejects anything that is not an ISO date", () => {
    expect(esFechaReal("not-a-date")).toBe(false);
    expect(esFechaReal("02/01/2026")).toBe(false);
  });
});

describe("aMinutos", () => {
  it("converts HH:MM to minutes since midnight", () => {
    expect(aMinutos("00:00")).toBe(0);
    expect(aMinutos("09:00")).toBe(540);
    expect(aMinutos("09:30")).toBe(570);
    expect(aMinutos("18:00")).toBe(1080);
  });

  it("tolerates a PostgREST HH:MM:SS value and reads only the first two fields", () => {
    expect(aMinutos("09:15:30")).toBe(555);
  });

  it("maps the end-of-day marker 24:00 to 1440", () => {
    expect(aMinutos("24:00")).toBe(1440);
  });

  it("throws on a malformed clock time", () => {
    expect(() => aMinutos("ab:cd")).toThrow(/Invalid clock time/);
  });
});

describe("formatoHora", () => {
  it("formats minutes back to HH:MM with zero padding", () => {
    expect(formatoHora(0)).toBe("00:00");
    expect(formatoHora(65)).toBe("01:05");
    expect(formatoHora(540)).toBe("09:00");
    expect(formatoHora(1080)).toBe("18:00");
  });

  it("renders exactly midnight as 24:00, the legal end-of-range marker", () => {
    expect(formatoHora(1440)).toBe("24:00");
  });
});

describe("rangosSeSolapan (half-open [start, end))", () => {
  it("detects a full and a partial overlap", () => {
    expect(rangosSeSolapan(540, 600, 540, 600)).toBe(true); // identical
    expect(rangosSeSolapan(540, 630, 600, 660)).toBe(true); // partial
    expect(rangosSeSolapan(540, 660, 570, 600)).toBe(true); // contained
  });

  it("treats back-to-back ranges as non-overlapping", () => {
    expect(rangosSeSolapan(540, 600, 600, 660)).toBe(false);
    expect(rangosSeSolapan(600, 660, 540, 600)).toBe(false);
  });

  it("treats disjoint ranges as non-overlapping", () => {
    expect(rangosSeSolapan(540, 600, 700, 760)).toBe(false);
  });
});
