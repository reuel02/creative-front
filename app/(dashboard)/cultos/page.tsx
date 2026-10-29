'use client';

import { Church, Plus, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Culto } from '@/lib/types/database';
import { usePerfil } from '@/components/perfil-provider';
import { isGestor } from '@/lib/permissoes';

/**
 * Formata a string ISO do banco (com ou sem offset) para exibição dd/mm/aaaa às HH:MM.
 * Lê a data/hora como string pura, sem converter pelo timezone do browser,
 * evitando o deslocamento UTC ↔ GMT-3.
 */
function formatarDataHora(iso: string): string {
  // Remove o offset (+00 / +00:00 / -03:00 / Z) para ler os componentes literais
  const semOffset = iso.replace(/([+-]\d{2}:?\d{2}|Z)$/, '');
  const [datePart, timePart] = semOffset.split('T');
  if (!datePart) return iso;
  const [ano, mes, dia] = datePart.split('-');
  const hora = timePart ? timePart.substring(0, 5) : '00:00';
  return `${dia}/${mes}/${ano} às ${hora}`;
}

/**
 * Extrai a parte de data (YYYY-MM-DD) da string ISO sem conversão de timezone.
 */
function extrairData(iso: string): string {
  return iso.split('T')[0] ?? '';
}

/**
 * Extrai a parte de hora (HH:MM) da string ISO sem conversão de timezone.
 */
function extrairHora(iso: string): string {
  const semOffset = iso.replace(/([+-]\d{2}:?\d{2}|Z)$/, '');
  const timePart = semOffset.split('T')[1] ?? '';
  return timePart.substring(0, 5);
}

export default function CultosPage() {
  // Somente administrador geral e líder do Creative cadastram/editam cultos
  const podeEditar = isGestor(usePerfil().role);
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal states
  const [modalAberto, setModalAberto] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [formNome, setFormNome] = useState('');
  const [formData, setFormData] = useState('');
  const [formHora, setFormHora] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    buscarCultos();
  }, []);

  async function buscarCultos() {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('cultos')
      .select('*')
      .order('data', { ascending: true });

    if (!error) setCultos((data as Culto[]) ?? []);
    setLoading(false);
  }

  function abrirModalCriar() {
    setEditandoId(null);
    setFormNome('');
    setFormData('');
    setFormHora('');
    setModalAberto(true);
  }

  function abrirModalEditar(culto: Culto) {
    setEditandoId(culto.id);
    setFormNome(culto.nome);
    // Lê data e hora diretamente da string, sem passar por Date()
    setFormData(extrairData(culto.data));
    setFormHora(extrairHora(culto.data));
    setModalAberto(true);
  }

  async function salvar() {
    if (!formNome || !formData || !formHora) {
      alert('Preencha todos os campos');
      return;
    }

    // Salva a string literal sem offset para evitar conversões indesejadas no banco/JS
    const dataISO = `${formData}T${formHora}:00`;
    setSalvando(true);

    const supabase = createClient();

    try {
      if (editandoId) {
        const { error } = await supabase
          .from('cultos')
          .update({ nome: formNome, data: dataISO })
          .eq('id', editandoId);
        if (error) throw error;
      } else {
        const { data: novo, error } = await supabase
          .from('cultos')
          .insert({ nome: formNome, data: dataISO })
          .select('id')
          .single();
        if (error) throw error;

        // Avisa os líderes por e-mail para criarem a escala (não bloqueia o fluxo)
        fetch('/api/notificacoes/novo-culto', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cultoId: novo?.id }),
        }).catch((e) => console.error('Falha ao notificar líderes:', e));
      }

      setModalAberto(false);
      buscarCultos();
    } catch (error) {
      console.error(error);
      alert('Erro ao salvar culto');
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(id: number) {
    if (!confirm('Tem certeza que deseja excluir este culto?')) return;

    const supabase = createClient();
    const { error } = await supabase.from('cultos').delete().eq('id', id);

    if (error) {
      console.error(error);
      alert('Erro ao excluir culto');
    } else {
      buscarCultos();
    }
  }

  return (
    <div className="flex flex-col gap-8 w-full max-w-7xl">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-bold text-gray-900 tracking-tight">
            Cultos
          </h1>
          <p className="text-gray-500">Gerenciar cultos e eventos</p>
        </div>
        {podeEditar && (
          <button
            onClick={abrirModalCriar}
            className="flex items-center gap-2 bg-gray-900 text-white text-sm font-semibold px-5 py-2.5 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer"
          >
            <Plus size={16} />
            Novo Culto
          </button>
        )}
      </div>

      {loading && <p className="text-sm text-gray-400">Carregando cultos...</p>}

      {/* Lista de Cultos */}
      {cultos.length === 0 && !loading && (
        <p className="text-sm text-gray-400">Nenhum culto cadastrado.</p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {cultos.map((culto) => (
          <div
            key={culto.id}
            className="bg-white border border-gray-200 rounded-2xl p-5 flex items-center justify-between hover:shadow-md transition-all group"
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                <Church size={20} className="text-gray-500" />
              </div>
              <div className="flex flex-col">
                <p className="text-sm font-semibold text-gray-900">
                  {culto.nome}
                </p>
                <p className="text-xs text-gray-500">
                  {formatarDataHora(culto.data)}
                </p>
              </div>
            </div>

            {podeEditar && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => abrirModalEditar(culto)}
                className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-400 hover:text-gray-700 cursor-pointer"
              >
                <Pencil size={16} />
              </button>
              <button
                onClick={() => excluir(culto.id)}
                className="p-2 rounded-lg hover:bg-red-50 transition-colors text-gray-400 hover:text-red-600 cursor-pointer"
              >
                <Trash2 size={16} />
              </button>
            </div>
            )}
          </div>
        ))}
      </div>

      {/* Modal Criar/Editar */}
      {modalAberto && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 w-full max-w-md flex flex-col gap-5 shadow-xl">
            <h2 className="text-xl font-bold text-gray-900">
              {editandoId ? 'Editar Culto' : 'Novo Culto'}
            </h2>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Nome</label>
              <input
                type="text"
                value={formNome}
                onChange={(e) => setFormNome(e.target.value)}
                placeholder="Ex: Culto de Domingo"
                className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Data</label>
              <input
                type="date"
                value={formData}
                onChange={(e) => setFormData(e.target.value)}
                className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">
                Horário <span className="text-xs text-gray-400">(GMT-3)</span>
              </label>
              <input
                type="time"
                value={formHora}
                onChange={(e) => setFormHora(e.target.value)}
                className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
              />
            </div>

            <div className="flex gap-3 mt-2">
              <button
                onClick={salvar}
                disabled={salvando}
                className="flex-1 bg-gray-900 text-white text-sm font-semibold py-3 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                {salvando ? 'Salvando...' : editandoId ? 'Salvar Alterações' : 'Criar Culto'}
              </button>
              <button
                onClick={() => setModalAberto(false)}
                className="flex-1 bg-gray-100 text-gray-700 text-sm font-semibold py-3 rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
