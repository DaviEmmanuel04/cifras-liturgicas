import { describe, expect, it } from "vitest";
import { posicaoNoRepertorio } from "./navegacaoRepertorio";

const ids = ["entrada", "gloria", "salmo", "comunhao"];

describe("posicaoNoRepertorio", () => {
  it("no meio, tem anterior e próxima", () => {
    expect(posicaoNoRepertorio(ids, undefined, "gloria")).toEqual({
      posicao: 2,
      total: 4,
      anterior: { musicaId: "entrada", versaoId: undefined },
      proxima: { musicaId: "salmo", versaoId: undefined },
    });
  });

  it("na primeira não tem anterior; na última não tem próxima", () => {
    expect(posicaoNoRepertorio(ids, undefined, "entrada")?.anterior).toBeUndefined();
    expect(posicaoNoRepertorio(ids, undefined, "comunhao")?.proxima).toBeUndefined();
  });

  it("leva a Versão fixada de cada vizinho", () => {
    expect(posicaoNoRepertorio(ids, { salmo: "v2" }, "gloria")?.proxima).toEqual({ musicaId: "salmo", versaoId: "v2" });
  });

  it("pula músicas que não existem mais", () => {
    const existe = (id: string) => id !== "salmo";
    expect(posicaoNoRepertorio(ids, undefined, "gloria", existe)).toEqual({
      posicao: 2,
      total: 3,
      anterior: { musicaId: "entrada", versaoId: undefined },
      proxima: { musicaId: "comunhao", versaoId: undefined },
    });
  });

  it("música fora do Repertório devolve null", () => {
    expect(posicaoNoRepertorio(ids, undefined, "outra")).toBeNull();
  });
});
