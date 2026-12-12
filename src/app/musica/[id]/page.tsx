"use client";

import Link from 'next/link';
import { CifraPagina } from '@/components/CifraPagina';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Suspense, useState, useEffect, use } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Musica } from '@/types/musica';
import { tablaturasDeFirestore } from '@/utils/tablaturaFirestore';
import { versoesDeFirestore } from '@/utils/versaoFirestore';
import { resolverVersaoIdEfetivo } from '@/utils/resolverVersao';
import { posicaoNoRepertorio, type ItemRepertorio } from '@/utils/navegacaoRepertorio';
import type { NavegacaoRepertorioProps } from '@/components/NavegacaoRepertorio';

type RepertorioNavegavel = { nome: string; musicasIds?: string[]; versoesFixadas?: Record<string, string> };

export default function MusicaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  return (
    <Suspense fallback={null}>
      <MusicaPageConteudo id={id} />
    </Suspense>
  );
}

/**
 * `useSearchParams` (o parâmetro `versao` da URL) exige uma fronteira de
 * Suspense própria — daí este componente separado do wrapper acima, que só
 * resolve `params`.
 */
function MusicaPageConteudo({ id }: { id: string }) {
  const [musica, setMusica] = useState<Musica | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const versaoIdNaUrl = searchParams.get('versao') ?? undefined;
  // Repertório de onde a música foi aberta (link vindo da lista ou compartilhado)
  const repertorioId = searchParams.get('rep');
  const [repertorio, setRepertorio] = useState<RepertorioNavegavel | null>(null);
  const [titulosVizinhos, setTitulosVizinhos] = useState<Record<string, { titulo: string; categoria?: string }>>({});

  useEffect(() => {
    async function fetchMusica() {
      try {
        const docRef = doc(db, 'musicas', id);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
          setNotFoundState(true);
        } else {
          const data = docSnap.data();
          setMusica({
            id: docSnap.id,
            ...data,
            tablaturas: tablaturasDeFirestore(data.tablaturas),
            versoes: data.versoes ? versoesDeFirestore(data.versoes) : undefined,
          } as Musica);
        }
      } catch (error) {
        console.error("Erro ao buscar música:", error);
        setNotFoundState(true);
      } finally {
        setLoading(false);
      }
    }
    fetchMusica();
  }, [id]);

  useEffect(() => {
    if (!repertorioId) return;
    getDoc(doc(db, 'repertorios', repertorioId))
      .then((snap) => setRepertorio(snap.exists() ? (snap.data() as RepertorioNavegavel) : null))
      .catch((error) => console.error("Erro ao buscar repertório:", error));
  }, [repertorioId]);

  const posicao = repertorio?.musicasIds ? posicaoNoRepertorio(repertorio.musicasIds, repertorio.versoesFixadas, id) : null;
  const anteriorId = posicao?.anterior?.musicaId;
  const proximaId = posicao?.proxima?.musicaId;

  // Títulos da anterior e da próxima, para os botões; uma Música apagada fica sem botão
  useEffect(() => {
    const faltando = [anteriorId, proximaId].filter((v): v is string => !!v);
    if (faltando.length === 0) return;
    Promise.all(faltando.map((vizinhoId) => getDoc(doc(db, 'musicas', vizinhoId))))
      .then((snaps) => {
        const titulos: Record<string, { titulo: string; categoria?: string }> = {};
        snaps.forEach((snap) => {
          if (snap.exists()) titulos[snap.id] = { titulo: snap.data().titulo, categoria: snap.data().categoria };
        });
        setTitulosVizinhos(titulos);
      })
      .catch((error) => console.error("Erro ao buscar músicas vizinhas:", error));
  }, [anteriorId, proximaId]);

  // Normaliza a URL quando `versaoIdNaUrl` aponta pra uma Versão que não
  // existe mais (ex. link salvo pra uma já apagada): o conteúdo já cai pra
  // Principal via resolverConteudoVersao, mas sem isto o endereço na barra —
  // e qualquer cópia dele — continuaria carregando o id morto pra sempre.
  useEffect(() => {
    if (!musica) return;

    const versaoIdResolvido = resolverVersaoIdEfetivo(musica, versaoIdNaUrl);
    if (versaoIdNaUrl && versaoIdNaUrl !== versaoIdResolvido) {
      const params = new URLSearchParams(searchParams.toString());
      if (versaoIdResolvido) {
        params.set('versao', versaoIdResolvido);
      } else {
        params.delete('versao');
      }
      const query = params.toString();
      router.replace(`/musica/${id}${query ? `?${query}` : ''}`, { scroll: false });
    }
  }, [musica, versaoIdNaUrl, id, router, searchParams]);

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center bg-[#f4f0e6]">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary-600"></div>
          <p className="mt-2 text-gray-600 font-medium">Carregando cifra...</p>
        </div>
      </div>
    );
  }

  if (notFoundState || !musica) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center bg-[#f4f0e6]">
        <h1 className="text-2xl font-bold text-gray-800 mb-4">Cifra não encontrada</h1>
        <Link href="/" className="text-primary-700 hover:text-primary-800 font-semibold hover:underline">
          &larr; Voltar para a lista
        </Link>
      </div>
    );
  }

  const handleSelecionarVersao = (novoVersaoId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('versao', novoVersaoId);
    router.push(`/musica/${id}?${params.toString()}`, { scroll: false });
  };

  const vizinho = (item?: ItemRepertorio) => {
    const info = item && titulosVizinhos[item.musicaId];
    if (!item || !info || !repertorioId) return undefined;
    const params = new URLSearchParams({ ...(item.versaoId ? { versao: item.versaoId } : {}), rep: repertorioId });
    return { ...info, onIr: () => router.push(`/musica/${item.musicaId}?${params.toString()}`) };
  };
  const navegacaoRepertorio: NavegacaoRepertorioProps | undefined =
    repertorio && posicao
      ? {
          nomeRepertorio: repertorio.nome,
          posicao: posicao.posicao,
          total: posicao.total,
          anterior: vizinho(posicao.anterior),
          proxima: vizinho(posicao.proxima),
        }
      : undefined;

  return (
    <CifraPagina
      musica={musica}
      versaoId={versaoIdNaUrl}
      onSelecionarVersao={handleSelecionarVersao}
      repertorio={navegacaoRepertorio}
      voltar={
        <Link
          href="/"
          className="print:hidden inline-block mb-6 text-primary-700 hover:text-primary-900 font-semibold transition-colors"
        >
          &larr; Voltar para a lista
        </Link>
      }
    />
  );
}
