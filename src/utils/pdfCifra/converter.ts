// Converte o texto posicionado de um PDF de cifra (ex.: "Cifra Club Document")
// para o formato de Cifra do site: acordes entre colchetes no meio da letra,
// `[D]Vem Se[Em]nhor!`. Ver CONTEXT.md, "Cifra".
//
// A conversão trabalha com a posição (x, y) de cada trecho de texto, e não com
// o texto "achatado": é a posição horizontal do acorde que diz sobre qual
// sílaba da linha de baixo ele cai.

import { inicioDaSilaba } from "./silabas";

/** Um trecho de texto do PDF com sua posição (pontos, origem embaixo à esquerda). */
export type ItemTexto = {
  texto: string;
  x: number;
  y: number;
  largura: number;
  /** Altura da fonte, em pontos. */
  tamanho: number;
  pagina: number;
};

export type ResultadoConversao = {
  letraCifra: string;
  titulo?: string;
  artista?: string;
  /** Tom em que os acordes estão escritos (a "forma", quando há capotraste). */
  tom?: string;
  capotraste?: number;
};

type Linha = {
  pagina: number;
  y: number;
  tamanho: number;
  texto: string;
  /** Posição x do começo de cada caractere de `texto`. */
  xs: number[];
  /** Largura média de um caractere na linha. */
  larguraChar: number;
};

const ACORDE = /^\(?[A-G][#b]?(?:m|M|maj|min|dim|aug|sus|add|°|º|\+)?[0-9]*(?:\([^)]*\))?(?:[#b+-]?[0-9]+)*(?:\/[A-G0-9][#b]?)?\)?$/;
const SECAO = /^\[([^\]]+)\]\s*(.*)$/;
const LIXO = /cifraclub|cifra club|^\d+\s*(\/|de)\s*\d+$|^p[áa]gina\s+\d+/i;

export function ehAcorde(token: string): boolean {
  return ACORDE.test(token);
}

const limparAcorde = (t: string) => t.replace(/^\((.*)\)$/, "$1");

function ehLinhaDeAcordes(texto: string): boolean {
  const tokens = texto.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  // Aceita marcações de repetição comuns ao lado dos acordes: (2x), x2, |
  const resto = tokens.filter((t) => !/^(\(?\d+x\)?|x\d+|\||-)$/i.test(t));
  return resto.length > 0 && resto.every(ehAcorde);
}

/** Agrupa os trechos em linhas (mesma página e mesma altura), da esquerda para a direita. */
export function agruparEmLinhas(itens: ItemTexto[]): Linha[] {
  const ordenados = itens
    .filter((it) => it.texto.length > 0 && it.tamanho > 0)
    .sort((a, b) => a.pagina - b.pagina || b.y - a.y || a.x - b.x);

  const grupos: ItemTexto[][] = [];
  for (const it of ordenados) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo[0].pagina === it.pagina && Math.abs(ultimo[0].y - it.y) < it.tamanho * 0.4) {
      ultimo.push(it);
    } else {
      grupos.push([it]);
    }
  }

  return grupos.map((grupo) => {
    grupo.sort((a, b) => a.x - b.x);
    let texto = "";
    const xs: number[] = [];
    let fimAnterior = -Infinity;
    let somaLargura = 0;
    let somaChars = 0;
    for (const it of grupo) {
      const larguraChar = it.largura / it.texto.length;
      if (it.texto.trim()) {
        somaLargura += it.largura;
        somaChars += it.texto.length;
      }
      // Lacuna visível entre trechos vira espaço
      if (texto && !texto.endsWith(" ") && !it.texto.startsWith(" ") && it.x - fimAnterior > larguraChar * 0.5) {
        texto += " ";
        xs.push(fimAnterior);
      }
      for (let k = 0; k < it.texto.length; k++) {
        texto += it.texto[k];
        xs.push(it.x + k * larguraChar);
      }
      fimAnterior = it.x + it.largura;
    }
    return {
      pagina: grupo[0].pagina,
      y: grupo[0].y,
      tamanho: Math.max(...grupo.map((g) => g.tamanho)),
      texto,
      xs,
      larguraChar: somaChars ? somaLargura / somaChars : grupo[0].tamanho * 0.6,
    };
  });
}

/** Acordes de uma linha, com a posição x de cada um. */
function acordesDaLinha(linha: Linha, aPartirDe = 0): Array<{ acorde: string; x: number }> {
  const resultado: Array<{ acorde: string; x: number }> = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(linha.texto)) !== null) {
    if (m.index < aPartirDe) continue;
    if (ehAcorde(m[0])) resultado.push({ acorde: limparAcorde(m[0]), x: linha.xs[m.index] });
  }
  return resultado;
}

const acordesSoltos = (acordes: Array<{ acorde: string }>) => acordes.map((a) => `[${a.acorde}]`).join(" ");

/** Índice do caractere da letra que fica embaixo da posição x. */
function indiceNaLetra(letra: Linha, x: number): number {
  const tolerancia = letra.larguraChar * 0.5;
  let indice = 0;
  for (let i = 0; i < letra.xs.length; i++) {
    if (letra.xs[i] <= x + tolerancia) indice = i;
    else break;
  }
  if (letra.xs.length && x > letra.xs[letra.xs.length - 1] + letra.larguraChar - tolerancia) {
    return letra.texto.length; // depois do fim da linha
  }
  return indice;
}

/** Move o índice para o começo da sílaba (ou da palavra seguinte, se cair num espaço). */
function ajustarParaSilaba(texto: string, indice: number): number {
  if (indice >= texto.length) return indice;
  if (/\s/.test(texto[indice])) {
    let j = indice;
    while (j < texto.length && /\s/.test(texto[j])) j++;
    return j < texto.length ? j : indice;
  }
  const letra = /[\p{L}]/u;
  if (!letra.test(texto[indice])) return indice; // pontuação
  let inicio = indice;
  while (inicio > 0 && letra.test(texto[inicio - 1])) inicio--;
  let fim = indice;
  while (fim < texto.length && letra.test(texto[fim])) fim++;
  return inicio + inicioDaSilaba(texto.slice(inicio, fim), indice - inicio);
}

/** Junta uma linha de acordes com a linha de letra logo abaixo. */
export function juntarAcordesELetra(acordes: Array<{ acorde: string; x: number }>, letra: Linha): string {
  const texto = letra.texto.replace(/\s+$/, "");
  const posicionados: Array<{ acorde: string; indice: number }> = [];
  const depoisDoFim: string[] = [];
  let anterior = -1;

  for (const { acorde, x } of acordes) {
    const bruto = indiceNaLetra(letra, x);
    if (bruto >= texto.length) {
      depoisDoFim.push(acorde);
      continue;
    }
    let indice = ajustarParaSilaba(texto, bruto);
    // Dois acordes não podem cair no mesmo ponto (ex.: "E A D7" sobre "Emanuel")
    if (indice <= anterior) indice = Math.max(bruto, anterior + 1);
    if (indice >= texto.length) {
      depoisDoFim.push(acorde);
      continue;
    }
    posicionados.push({ acorde, indice });
    anterior = indice;
  }

  let saida = "";
  let cursor = 0;
  for (const { acorde, indice } of posicionados) {
    saida += texto.slice(cursor, indice) + `[${acorde}]`;
    cursor = indice;
  }
  saida += texto.slice(cursor);
  if (depoisDoFim.length) saida += " " + acordesSoltos(depoisDoFim.map((acorde) => ({ acorde })));
  return saida.replace(/^\s+/, "");
}

/** Lê "Tom: F (com forma de D)" e "Capotraste: 3ª casa". */
export function interpretarTom(tomTexto?: string, capoTexto?: string): { tom?: string; capotraste?: number } {
  const resultado: { tom?: string; capotraste?: number } = {};
  if (tomTexto) {
    const forma = tomTexto.match(/forma de\s+([A-G][#b]?m?)/i);
    const tom = tomTexto.match(/^\s*([A-G][#b]?m?)\b/);
    resultado.tom = forma?.[1] ?? tom?.[1];
  }
  if (capoTexto) {
    const casa = capoTexto.match(/(\d+)/);
    if (casa) resultado.capotraste = Number(casa[1]);
  }
  return resultado;
}

const METADADO = /^(Tom|Afinação|Afinacao|Capotraste|Capo|Composição de|Composicao de)\s*:\s*(.*)$/i;

export function converterItensEmCifra(itens: ItemTexto[]): ResultadoConversao {
  const linhas = agruparEmLinhas(itens).filter((l) => l.texto.trim() && !LIXO.test(l.texto.trim()));
  if (linhas.length === 0) return { letraCifra: "" };

  // O tamanho de fonte mais comum é o do corpo da cifra; o que for bem maior
  // no topo da primeira página é título/artista.
  const contagem = new Map<number, number>();
  for (const l of linhas) {
    const t = Math.round(l.tamanho);
    contagem.set(t, (contagem.get(t) ?? 0) + l.texto.length);
  }
  const tamanhoCorpo = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0][0];

  const resultado: ResultadoConversao = { letraCifra: "" };
  const metadados: Record<string, string> = {};
  const cabecalhoGrande: string[] = [];
  const corpo: Linha[] = [];
  let corpoComecou = false;

  for (const l of linhas) {
    const t = l.texto.trim();
    const meta = t.match(METADADO);
    if (!corpoComecou && meta) {
      metadados[meta[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")] = meta[2].trim();
      continue;
    }
    if (!corpoComecou && l.pagina === 1 && l.tamanho > tamanhoCorpo * 1.2) {
      cabecalhoGrande.push(t);
      continue;
    }
    if (!corpoComecou && l.tamanho < tamanhoCorpo * 0.95 && !ehLinhaDeAcordes(t)) {
      continue; // linhas miúdas do cabeçalho
    }
    corpoComecou = true;
    corpo.push(l);
  }

  if (cabecalhoGrande[0]) resultado.titulo = cabecalhoGrande[0];
  const compositor = metadados["composicao de"];
  if (compositor) resultado.artista = compositor;
  else if (cabecalhoGrande[1]) resultado.artista = cabecalhoGrande[1];
  Object.assign(resultado, interpretarTom(metadados["tom"], metadados["capotraste"] ?? metadados["capo"]));

  const saida: string[] = [];
  const ehUltimaDaPagina = (i: number) => i + 1 >= corpo.length || corpo[i + 1].pagina !== corpo[i].pagina;

  for (let i = 0; i < corpo.length; i++) {
    const l = corpo[i];
    const t = l.texto.trim();

    const secao = t.match(SECAO);
    if (secao && !ehAcorde(secao[1])) {
      if (saida.length) saida.push("");
      saida.push(`${secao[1].trim()}:`);
      if (secao[2]) {
        const inicioResto = l.texto.indexOf(secao[2]);
        const acordes = acordesDaLinha(l, inicioResto);
        saida.push(acordes.length ? acordesSoltos(acordes) : secao[2]);
      }
      continue;
    }

    if (ehLinhaDeAcordes(t)) {
      const acordes = acordesDaLinha(l);
      const prox = corpo[i + 1];
      const mesmaPaginaPerto = prox && prox.pagina === l.pagina && l.y - prox.y <= l.tamanho * 2.2;
      const viraPagina = prox && ehUltimaDaPagina(i) && prox.pagina === l.pagina + 1;
      const proxEhLetra = prox && !ehLinhaDeAcordes(prox.texto.trim()) && !SECAO.test(prox.texto.trim());
      if (prox && proxEhLetra && (mesmaPaginaPerto || viraPagina)) {
        saida.push(juntarAcordesELetra(acordes, prox));
        i++;
      } else {
        saida.push(acordesSoltos(acordes));
      }
      continue;
    }

    saida.push(t);
  }

  resultado.letraCifra = saida.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return resultado;
}
