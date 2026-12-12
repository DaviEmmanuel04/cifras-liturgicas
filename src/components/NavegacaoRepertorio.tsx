"use client";

import { ArrowRight, ChevronLeft, ChevronRight, ListMusic } from "lucide-react";

export interface VizinhoRepertorio {
  titulo: string;
  categoria?: string;
  onIr: () => void;
}

export interface NavegacaoRepertorioProps {
  nomeRepertorio: string;
  posicao: number;
  total: number;
  anterior?: VizinhoRepertorio;
  proxima?: VizinhoRepertorio;
}

/** Barra no topo da cifra aberta a partir de um Repertório: onde está e anterior/próxima. */
export function BarraRepertorio({ nomeRepertorio, posicao, total, anterior, proxima }: NavegacaoRepertorioProps) {
  return (
    <nav
      aria-label="Navegação do repertório"
      className="print:hidden flex items-center gap-2 bg-white border border-gray-200/80 rounded-xl px-2 py-2 shadow-sm mb-4"
    >
      <button
        onClick={anterior?.onIr}
        disabled={!anterior}
        title={anterior ? `Anterior: ${anterior.titulo}` : "Esta é a primeira música"}
        aria-label="Música anterior"
        className="shrink-0 flex items-center justify-center w-9 h-9 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
      >
        <ChevronLeft size={20} />
      </button>

      <div className="min-w-0 grow text-center">
        <p className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-primary-750 truncate">
          <ListMusic size={13} className="shrink-0" />
          <span className="truncate">{nomeRepertorio}</span>
          <span className="shrink-0 text-gray-400 font-normal">· {posicao} de {total}</span>
        </p>
        {proxima && <p className="text-[11px] text-gray-500 truncate">Próxima: {proxima.titulo}</p>}
      </div>

      <button
        onClick={proxima?.onIr}
        disabled={!proxima}
        title={proxima ? `Próxima: ${proxima.titulo}` : "Esta é a última música"}
        aria-label="Próxima música"
        className="shrink-0 flex items-center justify-center w-9 h-9 rounded-lg text-gray-600 hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
      >
        <ChevronRight size={20} />
      </button>
    </nav>
  );
}

/**
 * Chamada para a próxima música no fim da cifra — é onde se chega depois de
 * cantar/rolar a letra inteira. Na última música, avisa que o repertório acabou.
 */
export function FimDaCifraRepertorio({ proxima, nomeRepertorio }: Pick<NavegacaoRepertorioProps, "proxima" | "nomeRepertorio">) {
  if (!proxima) {
    return (
      <p className="print:hidden text-center text-xs text-gray-500 mb-28">
        Fim do repertório <span className="font-semibold">{nomeRepertorio}</span>.
      </p>
    );
  }
  return (
    <button
      onClick={proxima.onIr}
      className="print:hidden group w-full flex items-center justify-between gap-3 bg-white hover:bg-primary-50 border border-gray-200/80 hover:border-primary-300 rounded-xl px-5 py-4 shadow-sm mb-28 text-left transition-colors cursor-pointer"
    >
      <span className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-widest text-gray-400">
          Próxima{proxima.categoria ? ` · ${proxima.categoria}` : ""}
        </span>
        <span className="block font-serif text-lg font-bold text-gray-800 truncate">{proxima.titulo}</span>
      </span>
      <ArrowRight size={20} className="shrink-0 text-primary-600 group-hover:translate-x-0.5 transition-transform" />
    </button>
  );
}
