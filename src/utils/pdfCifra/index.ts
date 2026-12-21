// Ponto de entrada usado pelo admin (roda no navegador, sem servidor).
import { converterItensEmCifra, type ResultadoConversao } from "./converter";
import { extrairItensDoPdf } from "./extrair";

export type { ResultadoConversao } from "./converter";

export async function converterPdfEmCifra(arquivo: File): Promise<ResultadoConversao> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  const dados = new Uint8Array(await arquivo.arrayBuffer());
  const itens = await extrairItensDoPdf(pdfjs, dados);
  return converterItensEmCifra(itens);
}
