/** Um item vizinho no Repertório: a Música e a Versão fixada nesse item, se houver. */
export interface ItemRepertorio {
  musicaId: string;
  versaoId?: string;
}

export interface PosicaoNoRepertorio {
  /** 1-based, para exibir ("3 de 7"). */
  posicao: number;
  total: number;
  anterior?: ItemRepertorio;
  proxima?: ItemRepertorio;
}

/**
 * Onde `musicaId` está no Repertório e quais são as músicas antes e depois —
 * só entre as que ainda existem (`existe`), para não levar a uma Música
 * apagada. `null` quando a Música não faz parte do Repertório.
 */
export function posicaoNoRepertorio(
  musicasIds: readonly string[],
  versoesFixadas: Readonly<Record<string, string>> | undefined,
  musicaId: string,
  existe: (id: string) => boolean = () => true
): PosicaoNoRepertorio | null {
  const ids = musicasIds.filter(existe);
  const indice = ids.indexOf(musicaId);
  if (indice === -1) return null;
  const item = (id: string | undefined): ItemRepertorio | undefined =>
    id === undefined ? undefined : { musicaId: id, versaoId: versoesFixadas?.[id] };
  return {
    posicao: indice + 1,
    total: ids.length,
    anterior: item(ids[indice - 1]),
    proxima: item(ids[indice + 1]),
  };
}
