import { describe, expect, it } from "vitest";
import { precisaDuasColunas } from "./colunasCifra";

describe("precisaDuasColunas", () => {
  it("música que cabe com sobra fica em uma coluna", () => {
    expect(precisaDuasColunas(400, 1000)).toBe(false);
  });

  it("música maior que a página vai para duas colunas", () => {
    expect(precisaDuasColunas(1300, 1000)).toBe(true);
  });

  it("no limite, a folga manda para duas colunas antes de transbordar", () => {
    expect(precisaDuasColunas(980, 1000)).toBe(true);
    expect(precisaDuasColunas(960, 1000)).toBe(false);
  });
});
