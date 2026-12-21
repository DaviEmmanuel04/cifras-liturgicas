import type { ItemTexto } from "./converter";

// Tipagem mínima do que usamos do pdf.js, para o mesmo código servir ao
// navegador (pdfjs-dist/build) e aos testes em Node (pdfjs-dist/legacy/build).
type PdfJsTextItem = { str?: string; transform?: number[]; width?: number; height?: number };
type PdfJsLike = {
  getDocument(src: { data: Uint8Array }): {
    promise: Promise<{
      numPages: number;
      getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
      destroy?: () => Promise<void>;
    }>;
  };
};

/** Lê todos os trechos de texto do PDF, com posição, página a página. */
export async function extrairItensDoPdf(pdfjs: PdfJsLike, dados: Uint8Array): Promise<ItemTexto[]> {
  const documento = await pdfjs.getDocument({ data: dados }).promise;
  const itens: ItemTexto[] = [];
  try {
    for (let pagina = 1; pagina <= documento.numPages; pagina++) {
      const page = await documento.getPage(pagina);
      const conteudo = await page.getTextContent();
      for (const bruto of conteudo.items as PdfJsTextItem[]) {
        if (typeof bruto.str !== "string" || !bruto.transform) continue;
        const [a, b, , , x, y] = bruto.transform;
        itens.push({
          texto: bruto.str,
          x,
          y,
          largura: bruto.width ?? 0,
          // height vem 0 nos espaços; o tamanho real da fonte está na matriz
          tamanho: bruto.height ? Math.hypot(a, b) : 0,
          pagina,
        });
      }
    }
  } finally {
    await documento.destroy?.();
  }
  return itens;
}
