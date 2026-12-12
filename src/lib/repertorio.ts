import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { tablaturasDeFirestore } from "@/utils/tablaturaFirestore";
import { versoesDeFirestore } from "@/utils/versaoFirestore";
import type { Musica } from "@/types/musica";

/**
 * Busca as Músicas de um Repertório, na ordem dele, já convertidas do formato
 * do Firestore. Músicas apagadas desde que entraram no Repertório são
 * ignoradas. Usado pelo Folheto e pelo PDF de cifras do Repertório.
 */
export async function carregarMusicasDoRepertorio(musicasIds: readonly string[]): Promise<Musica[]> {
  const snaps = await Promise.all(musicasIds.map((musicaId) => getDoc(doc(db, "musicas", musicaId))));
  return snaps
    .filter((snap) => snap.exists())
    .map((snap) => {
      const data = snap.data()!;
      return {
        id: snap.id,
        ...data,
        tablaturas: tablaturasDeFirestore(data.tablaturas),
        versoes: data.versoes ? versoesDeFirestore(data.versoes) : undefined,
      } as Musica;
    });
}
