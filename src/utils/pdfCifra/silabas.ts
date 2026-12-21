// Divisão silábica aproximada do português, só para posicionar acordes.
// Não precisa ser perfeita: o objetivo é puxar o acorde para o começo da
// sílaba em que ele cai ("co[D]linas" em vez de "col[D]inas").

const VOGAIS = "aeiouáéíóúâêôãõàü";
const FORTES = "aeoáéóâêô"; // vogais que formam sílaba própria após outra vogal
const NASAIS = "ãõ";

// Encontros consonantais que ficam juntos no começo da sílaba (pr-, ch-, lh-…)
const ENCONTROS = new Set([
  "ch", "lh", "nh",
  "br", "cr", "dr", "fr", "gr", "pr", "tr", "vr",
  "bl", "cl", "fl", "gl", "pl", "tl",
]);

const ehVogal = (c: string) => VOGAIS.includes(c.toLowerCase());

/**
 * Índices (dentro da palavra) onde cada sílaba começa. Sempre inclui 0.
 */
export function iniciosDeSilaba(palavra: string): number[] {
  const p = palavra.toLowerCase();
  // 1. Núcleos vocálicos, separando hiatos (Ema-nu-el, gló-ri-a)
  const nucleos: Array<[number, number]> = [];
  let i = 0;
  while (i < p.length) {
    if (!ehVogal(p[i])) { i++; continue; }
    // "qu"/"gu" + vogal: o u faz parte do ataque, não é núcleo
    if ((p[i] === "u" || p[i] === "ü") && i > 0 && (p[i - 1] === "q" || p[i - 1] === "g") && i + 1 < p.length && ehVogal(p[i + 1])) {
      i++;
      continue;
    }
    const inicio = i;
    let fim = i;
    while (fim + 1 < p.length && ehVogal(p[fim + 1])) {
      const atual = p[fim];
      const prox = p[fim + 1];
      const hiato = FORTES.includes(prox) && !NASAIS.includes(atual);
      if (hiato) break;
      fim++;
    }
    nucleos.push([inicio, fim]);
    i = fim + 1;
  }

  const inicios = [0];
  for (let n = 1; n < nucleos.length; n++) {
    const fimAnterior = nucleos[n - 1][1];
    const inicioAtual = nucleos[n][0];
    const consoantes = p.slice(fimAnterior + 1, inicioAtual);
    let inicio: number;
    if (consoantes.length <= 1) {
      inicio = fimAnterior + 1; // V-V (hiato) ou V-CV
    } else if (ENCONTROS.has(consoantes.slice(-2)) || /^[qg]u$/.test(consoantes.slice(-2))) {
      inicio = inicioAtual - 2; // VC-CCV / V-CCV
    } else {
      inicio = inicioAtual - 1; // VC-CV
    }
    if (inicio > inicios[inicios.length - 1]) inicios.push(inicio);
  }
  return inicios;
}

/** Começo da sílaba que contém o índice `indice` da palavra. */
export function inicioDaSilaba(palavra: string, indice: number): number {
  let melhor = 0;
  for (const inicio of iniciosDeSilaba(palavra)) {
    if (inicio <= indice) melhor = inicio;
  }
  return melhor;
}
