/**
 * Se uma música do PDF de cifras precisa de duas colunas: só quando, em uma
 * coluna, ela não cabe na área útil da página. A coluna dupla do CSS divide o
 * conteúdo ao meio mesmo quando sobra espaço, e uma música curta acabava
 * espremida em duas metades.
 *
 * `folga` desconta arredondamentos da medição na tela vs. a impressão, para
 * não deixar a última linha escapar para a página seguinte.
 */
export function precisaDuasColunas(alturaEmUmaColuna: number, alturaDaPagina: number, folga = 0.97): boolean {
  return alturaEmUmaColuna > alturaDaPagina * folga;
}
