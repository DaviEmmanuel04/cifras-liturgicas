"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs, doc, addDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { db, auth } from "@/lib/firebase";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X, Save, Plus, ArrowLeft, Calendar, FileText, Trash2, CheckCircle2, AlertCircle, Layers, BookOpen, ArrowDownUp, FileMusic } from "lucide-react";
import type { Musica } from "@/types/musica";
import { useCategorias } from "@/lib/categorias";
import { ordenarPelaMissa } from "@/utils/seletorMusicas";
import { SeletorMusicas } from "./SeletorMusicas";

type Repertorio = {
  id: string;
  nome: string;
  data: string;
  ativo: boolean;
  musicasIds: string[];
  /** Música → Versão fixada nesse item — ausente enquanto nenhum item deste Repertório fixa nada. Ver [[repertoriosComVersaoFixada]]. */
  versoesFixadas?: Record<string, string>;
  criadoPor?: string;
  criadoEm?: string;
  modificadoPor?: string;
  modificadoEm?: string;
};

// Componente individual arrastável
function SortableItem({
  id,
  musica,
  versaoFixadaId,
  onRemove,
  onSelecionarVersao,
}: {
  id: string;
  musica: Musica;
  versaoFixadaId?: string;
  onRemove: (id: string) => void;
  onSelecionarVersao: (musicaId: string, versaoId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  // `versoes` só existe a partir da segunda Versão criada (ADR 0003) — o
  // seletor só faz sentido a partir daí.
  const versoes = musica.versoes ?? [];

  return (
    <div ref={setNodeRef} style={style} className="flex items-center justify-between gap-2 bg-white p-3 rounded-lg border border-[#e4ded0] mb-2 shadow-sm z-10 relative">
      <div className="flex items-center gap-3 min-w-0">
        <button {...attributes} {...listeners} className="cursor-grab text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-100 shrink-0">
          <GripVertical size={18} />
        </button>
        <div className="min-w-0">
          <p className="font-medium text-gray-800 text-sm truncate">{musica.titulo}</p>
          <p className="text-[10px] text-gray-500">{musica.categoria} • {musica.tom}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {versoes.length > 0 && (
          <div className="flex items-center gap-1 bg-[#fbf9f4] border border-gray-250 rounded-lg px-2 py-1">
            <Layers size={12} className="text-gray-400" />
            <select
              value={versaoFixadaId ?? ""}
              onChange={(e) => onSelecionarVersao(musica.id, e.target.value)}
              title="Versão fixada pra este item do Repertório"
              className="bg-transparent text-[10px] font-semibold text-gray-600 border-none outline-none cursor-pointer max-w-[110px]"
            >
              <option value="">Principal (atual)</option>
              {versoes.map((versao) => (
                <option key={versao.id} value={versao.id}>
                  {versao.rotulo}
                </option>
              ))}
            </select>
          </div>
        )}
        <button onClick={() => onRemove(id)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-lg transition-colors">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

export function RepertorioManager({ musicas }: { musicas: Musica[] }) {
  const router = useRouter();
  const [repertorios, setRepertorios] = useState<Repertorio[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Estados de criação de novo repertório
  const [nomeNovo, setNomeNovo] = useState("");
  const [dataNova, setDataNova] = useState("");

  // Estados de edição do repertório selecionado
  const [selectedRepId, setSelectedRepId] = useState<string | null>(null);
  const [nomeEdicao, setNomeEdicao] = useState("");
  const [dataEdicao, setDataEdicao] = useState("");
  const [ativoEdicao, setAtivoEdicao] = useState(false);
  const [musicasIds, setMusicasIds] = useState<string[]>([]);
  const [versoesFixadas, setVersoesFixadas] = useState<Record<string, string>>({});
  const ordemCategorias = useCategorias();

  // Inicializar data padrão como a data atual local
  useEffect(() => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    setDataNova(`${yyyy}-${mm}-${dd}`);
  }, []);

  const fetchRepertorios = async () => {
    setLoading(true);
    try {
      const querySnapshot = await getDocs(collection(db, "repertorios"));
      const lista: Repertorio[] = [];
      querySnapshot.forEach((doc) => {
        lista.push({ id: doc.id, ...doc.data() } as Repertorio);
      });
      // Ordenar por data mais recente
      lista.sort((a, b) => b.data.localeCompare(a.data));
      setRepertorios(lista);
    } catch (e) {
      console.error("Erro ao carregar repertórios:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRepertorios();
  }, []);

  // Selecionar um repertório para carregar no editor
  const handleSelectRepertorio = (rep: Repertorio) => {
    setSelectedRepId(rep.id);
    setNomeEdicao(rep.nome);
    setDataEdicao(rep.data);
    setAtivoEdicao(rep.ativo);
    setMusicasIds(rep.musicasIds || []);
    setVersoesFixadas(rep.versoesFixadas || {});
  };

  // Cadastrar novo repertório
  const handleCreateRepertorio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomeNovo.trim() || !dataNova) return;

    setSaving(true);
    try {
      const emailUsuario = auth.currentUser?.email || "admin";
      const novoRep = {
        nome: nomeNovo.trim(),
        data: dataNova,
        ativo: false, // Por padrão inicia inativo
        musicasIds: [],
        criadoPor: emailUsuario,
        criadoEm: new Date().toISOString(),
        modificadoPor: emailUsuario,
        modificadoEm: new Date().toISOString()
      };

      const docRef = await addDoc(collection(db, "repertorios"), novoRep);
      const repCriado = { id: docRef.id, ...novoRep };
      
      setRepertorios(prev => [repCriado, ...prev].sort((a, b) => b.data.localeCompare(a.data)));
      setNomeNovo("");
      
      // Abre automaticamente o novo repertório para edição
      handleSelectRepertorio(repCriado);
    } catch (err) {
      console.error("Erro ao criar repertório:", err);
      alert("Erro ao criar o repertório.");
    } finally {
      setSaving(false);
    }
  };

  // Excluir um repertório
  const handleDeleteRepertorio = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Evita selecionar ao clicar em excluir
    if (!confirm("Deseja realmente excluir este repertório permanentemente?")) return;

    try {
      await deleteDoc(doc(db, "repertorios", id));
      setRepertorios(prev => prev.filter(r => r.id !== id));
      if (selectedRepId === id) {
        setSelectedRepId(null);
      }
    } catch (err) {
      console.error("Erro ao excluir:", err);
      alert("Erro ao excluir o repertório.");
    }
  };

  // Drag and Drop sensores
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setMusicasIds((items) => {
        const oldIndex = items.indexOf(active.id as string);
        const newIndex = items.indexOf(over.id as string);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleAddMusic = (id: string) => {
    setMusicasIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
  };

  const handleRemoveMusic = (id: string) => {
    setMusicasIds((ids) => ids.filter((i) => i !== id));
  };

  // Fixa (ou, com `versaoId` vazio, desfixa — volta a seguir a Principal) a
  // Versão usada por este item pra `musicaId`. Só estado local; persistido
  // junto do resto em handleSaveRepertorio.
  const handleSelecionarVersaoFixada = (musicaId: string, versaoId: string) => {
    setVersoesFixadas((atual) => {
      if (!versaoId) {
        return Object.fromEntries(Object.entries(atual).filter(([id]) => id !== musicaId));
      }
      return { ...atual, [musicaId]: versaoId };
    });
  };

  // Salvar alterações do repertório selecionado (incluindo metadados)
  const handleSaveRepertorio = async () => {
    if (await salvarRepertorio()) alert("Repertório atualizado com sucesso!");
  };

  // O Folheto e o PDF de cifras leem o Repertório salvo — salva antes para não
  // sair sem as últimas mudanças
  const handleAbrir = async (pagina: "folheto" | "cifras") => {
    if (await salvarRepertorio()) router.push(`/admin/repertorio/${selectedRepId}/${pagina}`);
  };

  const salvarRepertorio = async (): Promise<boolean> => {
    if (!selectedRepId) return false;
    setSaving(true);
    try {
      const emailUsuario = auth.currentUser?.email || "admin";
      // Só persiste fixações de músicas que continuam no repertório — uma
      // removida durante esta edição não deixa associação órfã salva.
      const versoesFixadasFiltradas = Object.fromEntries(
        Object.entries(versoesFixadas).filter(([musicaId]) => musicasIds.includes(musicaId))
      );
      const payload = {
        nome: nomeEdicao.trim(),
        data: dataEdicao,
        ativo: ativoEdicao,
        musicasIds: musicasIds,
        versoesFixadas: versoesFixadasFiltradas,
        modificadoPor: emailUsuario,
        modificadoEm: new Date().toISOString()
      };

      await updateDoc(doc(db, "repertorios", selectedRepId), payload);
      
      // Atualizar lista local
      setRepertorios(prev =>
        prev.map(r => (r.id === selectedRepId ? { ...r, ...payload } : r))
            .sort((a, b) => b.data.localeCompare(a.data))
      );
      return true;
    } catch (e) {
      console.error("Erro ao atualizar o repertório:", e);
      alert("Erro ao salvar as alterações do repertório.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-[#fcfaf2] p-8 rounded-xl border border-[#e4ded0] mb-8 text-center text-gray-600">
        <div className="inline-block animate-spin rounded-full h-6 w-6 border-t-2 border-b-2 border-primary-600 mb-2"></div>
        <p className="text-sm">Carregando gerenciador de repertórios...</p>
      </div>
    );
  }

  // Se houver um repertório selecionado, exibe o Editor Detalhado
  if (selectedRepId) {
    const repSelecionado = repertorios.find(r => r.id === selectedRepId);

    return (
      <div className="bg-[#fcfaf2] p-6 rounded-xl border border-[#e4ded0] mb-8 transition-all animate-fade-in">
        {/* Cabeçalho do Editor */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#e4ded0]">
          <button
            onClick={() => setSelectedRepId(null)}
            className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 font-medium transition-colors"
          >
            <ArrowLeft size={16} />
            Voltar para os Repertórios
          </button>
          
          <div className="flex gap-2">
            <button
              onClick={() => handleAbrir("folheto")}
              disabled={saving || !nomeEdicao.trim() || !dataEdicao}
              title="Salva o Repertório e monta o folheto"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 disabled:opacity-50 border border-gray-300 text-gray-800 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <BookOpen size={16} />
              Folheto
            </button>
            <button
              onClick={() => handleAbrir("cifras")}
              disabled={saving || !nomeEdicao.trim() || !dataEdicao}
              title="Salva o Repertório e monta o PDF com as cifras"
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-white hover:bg-gray-50 disabled:opacity-50 border border-gray-300 text-gray-800 px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <FileMusic size={16} />
              Cifras
            </button>
            <button
              onClick={handleSaveRepertorio}
              disabled={saving || !nomeEdicao.trim() || !dataEdicao}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <Save size={16} />
              {saving ? "Salvando..." : "Salvar Repertório"}
            </button>
          </div>
        </div>

        {/* Formulário de Metadados do Evento */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Nome do Evento / Celebração</label>
            <input
              type="text"
              required
              value={nomeEdicao}
              onChange={(e) => setNomeEdicao(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
              placeholder="Ex: Missa de Domingo - 10:00"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Data da Celebração</label>
            <input
              type="date"
              required
              value={dataEdicao}
              onChange={(e) => setDataEdicao(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-lg bg-white text-gray-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
            />
          </div>

          <div className="flex items-center pt-5">
            <label className="flex items-center gap-3 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={ativoEdicao}
                onChange={(e) => setAtivoEdicao(e.target.checked)}
                className="rounded border-gray-300 text-primary-600 focus:ring-primary-500 w-5 h-5 bg-white transition-colors cursor-pointer"
              />
              <span className="text-sm font-medium text-gray-700 group-hover:text-gray-900 transition-colors">
                Exibir na Página Inicial (Repertório Ativo)
              </span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Adicionar Músicas */}
        <div>
          <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wider mb-3">Adicionar Músicas</h3>
          <SeletorMusicas
            musicas={musicas}
            selecionadas={musicasIds}
            onAdicionar={handleAddMusic}
            onRemover={handleRemoveMusic}
          />
        </div>

        {/* Lista Arrastável */}
        <div className="bg-[#fbf9f4] p-4 rounded-xl border border-[#e4ded0]/80">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
              Ordem de Execução {musicasIds.length > 0 && <span className="text-gray-400">({musicasIds.length})</span>}
            </h3>
            {musicasIds.length > 1 && (
              <button
                type="button"
                onClick={() => setMusicasIds((ids) => ordenarPelaMissa(ids, musicas, ordemCategorias))}
                title="Reorganiza pela ordem das categorias (Entrada, Ato Penitencial, Glória...)"
                className="flex items-center gap-1 text-[11px] font-semibold text-primary-700 hover:text-primary-900 hover:bg-primary-50 px-2 py-1 rounded-md transition-colors"
              >
                <ArrowDownUp size={12} />
                Ordenar pela missa
              </button>
            )}
          </div>
          {musicasIds.length === 0 ? (
            <div className="text-center py-10 text-gray-500 border-2 border-dashed border-[#e4ded0] rounded-lg text-sm">
              <FileText className="mx-auto text-gray-400 mb-2" size={32} />
              Nenhuma música selecionada para este repertório.
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={musicasIds} strategy={verticalListSortingStrategy}>
                <div className="space-y-1">
                  {musicasIds.map((id) => {
                    const musica = musicas.find((m) => m.id === id);
                    if (!musica) return null;
                    return (
                      <SortableItem
                        key={id}
                        id={id}
                        musica={musica}
                        versaoFixadaId={versoesFixadas[id]}
                        onRemove={handleRemoveMusic}
                        onSelecionarVersao={handleSelecionarVersaoFixada}
                      />
                    );
                  })}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>
        </div>

        {/* Rodapé do Editor */}
        <div className="mt-6 pt-4 border-t border-[#e4ded0] flex justify-between items-center text-xs text-gray-400">
          <div>
            {repSelecionado?.criadoPor && (
              <p>Criado por {repSelecionado.criadoPor} em {new Date(repSelecionado.criadoEm || "").toLocaleDateString()}</p>
            )}
          </div>
          <button
            onClick={(e) => handleDeleteRepertorio(selectedRepId, e)}
            className="flex items-center gap-1.5 text-red-600 hover:text-red-800 font-semibold transition-colors"
          >
            <Trash2 size={14} />
            Excluir Repertório
          </button>
        </div>
      </div>
    );
  }

  // Caso contrário, exibe o painel de listagem e criação de repertórios
  return (
    <div className="bg-[#fcfaf2] p-6 rounded-xl border border-[#e4ded0] mb-8">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Painel Esquerdo: Lista de Repertórios */}
        <div className="lg:col-span-2">
          <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2 mb-1">
            <span>📅</span> Repertórios e Eventos
          </h2>
          <p className="text-xs text-gray-500 mb-6">
            Selecione uma celebração abaixo para gerenciar a lista de cânticos ou crie uma nova à direita.
          </p>

          {repertorios.length === 0 ? (
            <div className="text-center py-12 text-gray-500 border-2 border-dashed border-[#e4ded0] rounded-lg">
              <Calendar className="mx-auto text-gray-400 mb-2" size={40} />
              Nenhum repertório cadastrado no momento.
            </div>
          ) : (
            <div className="grid gap-3 max-h-[450px] overflow-y-auto pr-1">
              {repertorios.map((rep) => {
                // Formatar data local
                let dataFormatada = rep.data;
                try {
                  const [ano, mes, dia] = rep.data.split("-");
                  if (ano && mes && dia) {
                    dataFormatada = `${dia}/${mes}/${ano}`;
                  }
                } catch {}

                return (
                  <div
                    key={rep.id}
                    onClick={() => handleSelectRepertorio(rep)}
                    className="bg-white p-4 rounded-xl border border-[#e4ded0] hover:border-primary-500 shadow-sm hover:shadow transition-all duration-150 cursor-pointer flex items-center justify-between group"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold text-gray-800 text-sm group-hover:text-primary-600 transition-colors">
                          {rep.nome}
                        </h3>
                        {rep.ativo ? (
                          <span className="flex items-center gap-0.5 bg-green-50 text-green-700 border border-green-200 px-2 py-0.5 rounded-full text-[9px] font-bold">
                            <CheckCircle2 size={8} /> Ativo
                          </span>
                        ) : (
                          <span className="bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full text-[9px] font-bold">
                            Rascunho
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} /> {dataFormatada}
                        </span>
                        <span>•</span>
                        <span>{rep.musicasIds?.length || 0} música(s)</span>
                      </div>
                    </div>
                    
                    <button
                      onClick={(e) => handleDeleteRepertorio(rep.id, e)}
                      className="opacity-0 group-hover:opacity-100 p-2 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                      title="Excluir"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Painel Direito: Formulário de Criação */}
        <div className="bg-white p-6 rounded-xl border border-[#e4ded0] shadow-sm h-fit">
          <h3 className="font-bold text-gray-800 text-base mb-4 flex items-center gap-1.5">
            <Plus size={18} className="text-primary-500" />
            Novo Repertório
          </h3>
          <form onSubmit={handleCreateRepertorio} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Nome da Celebração</label>
              <input
                type="text"
                required
                value={nomeNovo}
                onChange={(e) => setNomeNovo(e.target.value)}
                placeholder="Ex: Missa de Domingo - 19:00"
                className="w-full p-2.5 border border-gray-300 rounded-lg bg-gray-50 text-gray-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
              />
            </div>
            
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5 uppercase tracking-wider">Data</label>
              <input
                type="date"
                required
                value={dataNova}
                onChange={(e) => setDataNova(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-lg bg-gray-50 text-gray-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={saving || !nomeNovo.trim() || !dataNova}
              className="w-full flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white p-2.5 rounded-lg text-sm font-semibold transition-colors mt-2"
            >
              <Plus size={16} />
              Criar e Editar Cifras
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}
