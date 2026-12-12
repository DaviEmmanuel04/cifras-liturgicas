"use client";

import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, FileDown } from "lucide-react";
import { db } from "@/lib/firebase";
import { carregarMusicasDoRepertorio } from "@/lib/repertorio";
import { CifraRenderer } from "@/components/CifraRenderer";
import { dataPorExtenso } from "@/utils/dataPorExtenso";
import { resolverConteudoVersao } from "@/utils/resolverVersao";
import { tomRealComCapotraste } from "@/utils/transposicao";
import { precisaDuasColunas } from "@/utils/colunasCifra";
import type { Musica } from "@/types/musica";

type RepertorioCifras = {
  nome: string;
  data: string;
  musicasIds: string[];
  versoesFixadas?: Record<string, string>;
};

type CifraDoRepertorio = {
  musica: Musica;
  tom: string;
  capotraste: number;
  letraCifra: string;
};

/** "Tom: D", ou com capotraste "Tom: E com forma de D (capotraste na 2ª casa)" — como na página da cifra. */
function rotuloTom({ tom, capotraste }: Pick<CifraDoRepertorio, "tom" | "capotraste">): string {
  if (!tom) return "";
  return capotraste > 0
    ? `Tom: ${tomRealComCapotraste(tom, capotraste)} com forma de ${tom} (capotraste na ${capotraste}ª casa)`
    : `Tom: ${tom}`;
}

// Área útil da página A4 com margem de 14mm (ver @page abaixo)
const LARGURA_UTIL = "182mm";
const ALTURA_UTIL = "269mm";

/** Cabeçalho e cifra de uma música — o mesmo conteúdo na página e na medição. */
function MusicaDoRepertorio({ cifra, numero, duasColunas }: { cifra: CifraDoRepertorio; numero: number; duasColunas: boolean }) {
  return (
    <>
      <header className="mb-5 pb-4 border-b border-gray-200 break-inside-avoid">
        <p className="uppercase tracking-[0.2em] text-[10px] font-semibold text-primary-700">
          {numero} · {cifra.musica.categoria}
        </p>
        <h2 className="font-serif text-2xl font-bold text-gray-900 leading-tight">{cifra.musica.titulo}</h2>
        {cifra.musica.artista && <p className="text-sm text-gray-500 italic">de {cifra.musica.artista}</p>}
        {cifra.tom && <p className="mt-2 text-xs font-mono font-bold text-primary-750">{rotuloTom(cifra)}</p>}
      </header>
      <div className={duasColunas ? "print-columns-2" : undefined}>
        <CifraRenderer texto={cifra.letraCifra} />
      </div>
    </>
  );
}

/**
 * PDF com as cifras de todas as músicas de um Repertório, na ordem dele e na
 * Versão fixada em cada item (ou na Principal). Cada música começa numa
 * página nova; a capa com índice é opcional. Gerado pela impressão do
 * navegador ("Salvar como PDF"), como o Folheto.
 */
export default function CifrasRepertorioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [repertorio, setRepertorio] = useState<RepertorioCifras | null>(null);
  const [cifras, setCifras] = useState<CifraDoRepertorio[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [comCapa, setComCapa] = useState(true);
  const [duasColunas, setDuasColunas] = useState(true);
  // Músicas que não cabem numa página em uma coluna — só elas vão para duas
  const [naoCabemEmUmaColuna, setNaoCabemEmUmaColuna] = useState<Set<string>>(new Set());
  const medicaoRef = useRef<HTMLDivElement>(null);
  const alturaPaginaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function carregar() {
      try {
        const repSnap = await getDoc(doc(db, "repertorios", id));
        if (!repSnap.exists()) return;
        const rep = repSnap.data() as RepertorioCifras;
        setRepertorio(rep);
        const musicas = await carregarMusicasDoRepertorio(rep.musicasIds ?? []);
        setCifras(
          musicas.map((musica) => {
            const conteudo = resolverConteudoVersao(musica, rep.versoesFixadas?.[musica.id]);
            return { musica, tom: conteudo.tom, capotraste: conteudo.capotraste ?? 0, letraCifra: conteudo.letraCifra };
          })
        );
      } catch (error) {
        console.error("Erro ao carregar as cifras do repertório:", error);
      } finally {
        setCarregando(false);
      }
    }
    carregar();
  }, [id]);

  useLayoutEffect(() => {
    if (cifras.length === 0) return;
    let cancelado = false;
    // Sem esperar as fontes, a medição sai com a fonte de fallback e erra a altura
    document.fonts.ready.then(() => {
      if (cancelado || !medicaoRef.current || !alturaPaginaRef.current) return;
      const alturaPagina = alturaPaginaRef.current.getBoundingClientRect().height;
      const ids = new Set<string>();
      medicaoRef.current.querySelectorAll<HTMLElement>("[data-musica]").forEach((el) => {
        if (precisaDuasColunas(el.getBoundingClientRect().height, alturaPagina)) ids.add(el.dataset.musica!);
      });
      setNaoCabemEmUmaColuna(ids);
    });
    return () => {
      cancelado = true;
    };
  }, [cifras]);

  const baixar = () => {
    // O navegador sugere o título da aba como nome do PDF
    const tituloOriginal = document.title;
    document.title = `Cifras - ${repertorio?.nome ?? ""} - ${repertorio?.data ?? ""}`;
    window.addEventListener("afterprint", () => (document.title = tituloOriginal), { once: true });
    window.print();
  };

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary-500"></div>
      </div>
    );
  }

  if (!repertorio) {
    return (
      <div className="max-w-xl mx-auto py-16 text-center text-gray-600">
        <p>Repertório não encontrado.</p>
        <Link href="/admin/dashboard" className="text-primary-700 font-semibold">Voltar ao painel</Link>
      </div>
    );
  }

  return (
    <div className="px-4 py-6 lg:flex lg:items-start lg:gap-6 print:p-0">
      <style>{`@media print { @page { size: A4 portrait; margin: 14mm; } }`}</style>

      <aside className="print:hidden lg:sticky lg:top-24 lg:w-80 shrink-0 bg-[#fcfaf2] p-5 rounded-xl border border-[#e4ded0] mb-6 space-y-4">
        <Link
          href="/admin/dashboard"
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 font-medium transition-colors"
        >
          <ArrowLeft size={16} />
          Voltar ao painel
        </Link>

        <div>
          <h1 className="font-bold text-gray-800">Cifras do Repertório</h1>
          <p className="text-xs text-gray-500">{repertorio.nome}</p>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={comCapa}
              onChange={(e) => setComCapa(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            Incluir capa com índice
          </label>
          <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={duasColunas}
              onChange={(e) => setDuasColunas(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            Duas colunas quando a música não couber na página
          </label>
        </div>

        <button
          onClick={baixar}
          disabled={cifras.length === 0}
          className="w-full flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white px-3 py-2.5 rounded-lg text-sm font-semibold transition-colors"
        >
          <FileDown size={16} />
          Baixar PDF / Imprimir
        </button>

        <div className="text-xs text-gray-600 bg-white border border-[#e4ded0] rounded-lg p-3 space-y-1">
          <p>
            Na janela que abrir, escolha <strong>Salvar como PDF</strong> para baixar, ou uma impressora para imprimir
            (papel <strong>A4</strong>, retrato).
          </p>
          <p>Cada música começa numa página nova, no Tom da Versão escolhida no Repertório.</p>
        </div>

        <p className="text-[10px] text-gray-400">As músicas, a ordem e as Versões vêm do Repertório salvo.</p>
      </aside>

      {/* Medição: cada música em uma coluna, na largura útil do A4, fora da tela */}
      <div
        ref={medicaoRef}
        aria-hidden
        className="print:hidden fixed top-0 left-[-10000px] invisible"
        style={{ width: LARGURA_UTIL }}
      >
        <div ref={alturaPaginaRef} style={{ height: ALTURA_UTIL }} />
        {cifras.map((cifra, i) => (
          <div key={cifra.musica.id} data-musica={cifra.musica.id}>
            <MusicaDoRepertorio cifra={cifra} numero={i + 1} duasColunas={false} />
          </div>
        ))}
      </div>

      <div className="grow min-w-0 space-y-6 print:space-y-0">
        {cifras.length === 0 && (
          <div className="max-w-xl mx-auto p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900">
            Este Repertório ainda não tem cânticos salvos. Adicione as músicas no Repertório e salve.
          </div>
        )}

        {comCapa && cifras.length > 0 && (
          <section className="bg-white p-8 md:p-10 rounded-xl border border-[#e4ded0] shadow-sm print-clean">
            <div className="flex items-center gap-4 mb-8">
              <Image src="/logo-principal.png" alt="" width={56} height={56} className="object-contain grayscale" />
              <div>
                <p className="uppercase tracking-[0.25em] text-[10px] font-semibold text-gray-500">Cifras do Repertório</p>
                <h2 className="font-serif text-3xl font-bold text-gray-900 leading-tight">{repertorio.nome}</h2>
                <p className="font-serif italic text-gray-600">{dataPorExtenso(repertorio.data)}</p>
              </div>
            </div>
            <ol className="divide-y divide-gray-200 border-t border-gray-200">
              {cifras.map((cifra, i) => (
                <li key={cifra.musica.id} className="flex items-baseline gap-3 py-2 text-sm">
                  <span className="w-6 shrink-0 text-right font-mono text-gray-400">{i + 1}.</span>
                  <span className="w-32 shrink-0 uppercase tracking-wider text-[10px] font-semibold text-primary-700">
                    {cifra.musica.categoria}
                  </span>
                  <span className="grow font-medium text-gray-800">{cifra.musica.titulo}</span>
                  <span className="shrink-0 font-mono text-xs text-gray-500">{cifra.tom}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {cifras.map((cifra, i) => (
          <article
            key={cifra.musica.id}
            className="bg-white p-6 md:p-8 rounded-xl border border-[#e4ded0] shadow-sm print-clean"
            // Cada música abre página nova — menos a primeira quando não há capa
            style={comCapa || i > 0 ? { breakBefore: "page" } : undefined}
          >
            <MusicaDoRepertorio
              cifra={cifra}
              numero={i + 1}
              duasColunas={duasColunas && naoCabemEmUmaColuna.has(cifra.musica.id)}
            />
          </article>
        ))}
      </div>
    </div>
  );
}
