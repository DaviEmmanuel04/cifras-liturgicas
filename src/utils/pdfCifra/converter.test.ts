import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { converterItensEmCifra, interpretarTom, type ItemTexto } from "./converter";
import { extrairItensDoPdf } from "./extrair";
import { iniciosDeSilaba } from "./silabas";

const fixtures = path.join(import.meta.dirname, "__fixtures__");

// Monta itens de uma fonte monoespaçada (6 pt por caractere), como o PDF do Cifra Club.
function linha(texto: string, y: number, pagina = 1, tamanho = 10): ItemTexto[] {
  const itens: ItemTexto[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) {
    itens.push({ texto: m[0], x: 30 + m.index * 6, y, largura: m[0].length * 6, tamanho, pagina });
  }
  return itens;
}

describe("iniciosDeSilaba", () => {
  it.each([
    ["colinas", ["co", "li", "nas"]],
    ["caminhos", ["ca", "mi", "nhos"]],
    ["brotar", ["bro", "tar"]],
    ["horizontes", ["ho", "ri", "zon", "tes"]],
    ["Emanuel", ["E", "ma", "nu", "el"]],
    ["quer", ["quer"]],
    ["salvar", ["sal", "var"]],
    ["pão", ["pão"]],
  ])("%s", (palavra, silabas) => {
    const inicios = iniciosDeSilaba(palavra);
    const partes = inicios.map((ini, i) => palavra.slice(ini, inicios[i + 1]));
    expect(partes).toEqual(silabas);
  });
});

describe("interpretarTom", () => {
  it("usa a forma quando há capotraste", () => {
    expect(interpretarTom("F (com forma de D)", "3ª casa")).toEqual({ tom: "D", capotraste: 3 });
  });
  it("aceita tom simples", () => {
    expect(interpretarTom("Am")).toEqual({ tom: "Am" });
  });
});

describe("converterItensEmCifra", () => {
  it("coloca o acorde no começo da sílaba em que ele cai", () => {
    const r = converterItensEmCifra([
      ...linha("      D         G       D", 100),
      ...linha("As colinas vão ser abaixadas", 85),
    ]);
    expect(r.letraCifra).toBe("As co[D]linas vão [G]ser abai[D]xadas");
  });

  it("não junta dois acordes no mesmo ponto e põe os que sobram no fim", () => {
    const r = converterItensEmCifra([
      // G e A caem na mesma sílaba ("Deus"); D e E ficam depois do fim
      ...linha(" G A                D E", 100),
      ...linha("Deus conosco", 85),
    ]);
    expect(r.letraCifra).toBe("[G]Deu[A]s conosco [D] [E]");
  });

  it("transforma [Seção] em título e mantém acordes sem letra", () => {
    const r = converterItensEmCifra([
      ...linha("[Intro] D G A", 100),
      ...linha("[Refrão]", 70),
      ...linha(" D", 55),
      ...linha("Vem Senhor", 40),
    ]);
    expect(r.letraCifra).toBe("Intro:\n[D] [G] [A]\n\nRefrão:\n[D]Vem Senhor");
  });

  it("junta acordes do fim de uma página com a letra do começo da próxima", () => {
    const r = converterItensEmCifra([
      ...linha("Primeira linha", 300, 1),
      ...linha("     G", 40, 1),
      ...linha("Deus conosco", 780, 2),
    ]);
    expect(r.letraCifra).toBe("Primeira linha\nDeus [G]conosco");
  });

  it("converte o PDF do Cifra Club de ponta a ponta", async () => {
    const dados = new Uint8Array(fs.readFileSync(path.join(fixtures, "as-colinas-vao-ser-abaixadas.pdf")));
    const itens = await extrairItensDoPdf(pdfjs as never, dados);
    const r = converterItensEmCifra(itens);
    expect(r.titulo).toBe("As Colinas Vão Ser Abaixadas");
    expect(r.artista).toBe("Ir. Miria T. Kolling");
    expect(r.tom).toBe("D");
    expect(r.capotraste).toBe(3);
    const esperado = fs.readFileSync(path.join(fixtures, "as-colinas-vao-ser-abaixadas.esperado.txt"), "utf8").trim();
    expect(r.letraCifra).toBe(esperado);
  });
});
