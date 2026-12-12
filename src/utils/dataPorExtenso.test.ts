import { describe, expect, it } from "vitest";
import { dataPorExtenso } from "./dataPorExtenso";

describe("dataPorExtenso", () => {
  it("escreve dia da semana, dia, mês e ano, com inicial maiúscula", () => {
    expect(dataPorExtenso("2026-12-13")).toBe("Domingo, 13 de dezembro de 2026");
  });
});
