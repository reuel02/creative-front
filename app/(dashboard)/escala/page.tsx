'use client';

import { useEffect, useMemo, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Church, ChevronDown, AlertCircle, Info, Users, Loader2, Zap, History } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Culto, Departamento } from '@/lib/types/database';
import { useValidacaoEscala } from '@/hooks/useValidacaoEscala';
import { usePerfil } from '@/components/perfil-provider';
import { isGestor } from '@/lib/permissoes';
import VoluntarioAvatar from '@/components/voluntario-avatar';
import {
  agoraBrasilia,
  chaveOrdenavel,
  formatarData,
  formatarDiaMes,
  extrairHora,
  nomeDiaSemana,
} from '@/lib/datas';
import {
  calcularBloqueio,
  gerarEscalaRapida,
  ordenarCultos,
  ultimaEscala,
  type Rascunho,
} from '@/lib/escalas/regras';

/** Limites de voluntários por departamento */
const LIMITES_DEPARTAMENTO: Record<string, number> = {
  'Corte': 2,
  'Datashow': 1,
  'Iluminação': 2,
  'Stories': 2,
  'Foto': 2,
};

const VAGAS_PADRAO = 3;

function formatarCulto(culto: Culto): string {
  return `${culto.nome} — ${nomeDiaSemana(culto.data)}, ${formatarData(culto.data)} às ${extrairHora(culto.data)}`;
}

function EscalaForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const perfil = usePerfil();
  const editId = searchParams.get('id');
  const editEscalaId = editId ? Number(editId) : null;

  // Dados do banco
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);

  // Form state
  const [departamentoId, setDepartamentoId] = useState<number | ''>('');
  const [cultosSel, setCultosSel] = useState<number[]>([]);
  const [rascunho, setRascunho] = useState<Rascunho>({});
  const [observacoes, setObservacoes] = useState('');
  const [vagas, setVagas] = useState(VAGAS_PADRAO);
  const [salvando, setSalvando] = useState(false);
  const [initialLoading, setInitialLoading] = useState(!!editId);

  const {
    loading: loadingValidacao,
    voluntarios,
    escalasExistentes,
    ctx,
    equipeReduzida,
  } = useValidacaoEscala(departamentoId, cultos, editEscalaId);

  const deptSelecionado = departamentos.find((d) => d.id === departamentoId);
  const limiteMaximo = deptSelecionado ? LIMITES_DEPARTAMENTO[deptSelecionado.nome] ?? 99 : 99;

  // Cultos futuros (criação) ou apenas o culto da escala (edição)
  const cultosListados = useMemo(() => {
    const ordenados = ordenarCultos(cultos);
    if (editEscalaId) return ordenados.filter((c) => cultosSel.includes(c.id));
    const agora = agoraBrasilia();
    return ordenados.filter((c) => chaveOrdenavel(c.data) >= agora);
  }, [cultos, cultosSel, editEscalaId]);

  const cultosSelecionados = useMemo(
    () => ordenarCultos(cultos.filter((c) => cultosSel.includes(c.id))),
    [cultos, cultosSel]
  );

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      // Cultos, departamentos e (em edição) a própria escala carregam em paralelo
      await Promise.all([
        supabase
          .from('cultos')
          .select('*')
          .order('data', { ascending: true })
          .then(({ data }) => data && setCultos(data as Culto[])),
        supabase
          .from('departamentos')
          .select('*')
          .order('nome')
          .then(({ data }) => {
            if (!data) return;
            const todos = data as Departamento[];
            setDepartamentos(
              isGestor(perfil.role)
                ? todos
                : todos.filter((d) => perfil.departamentosLiderados.includes(d.id))
            );
          }),
        editEscalaId ? carregarEscala(editEscalaId) : Promise.resolve(),
      ]);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editEscalaId]);

  async function carregarEscala(id: number) {
    const supabase = createClient();
    // A escala e seus vínculos dependem só do id — buscados juntos
    const [{ data: escala, error: errE }, { data: vinculos }] = await Promise.all([
      supabase.from('escalas').select('*').eq('id', id).single(),
      supabase.from('escala_voluntarios').select('voluntario_id').eq('escala_id', id),
    ]);
    if (errE || !escala) {
      alert('Escala não encontrada');
      router.push('/');
      return;
    }
    setDepartamentoId(escala.departamento_id);
    setObservacoes(escala.observacoes || '');
    if (escala.culto_id) {
      setCultosSel([escala.culto_id]);
      setRascunho({
        [escala.culto_id]: (vinculos ?? []).map((v: { voluntario_id: number }) => v.voluntario_id),
      });
    }
    setInitialLoading(false);
  }

  function trocarDepartamento(id: number | '') {
    setDepartamentoId(id);
    setRascunho({});
    setCultosSel([]);
    const nome = departamentos.find((d) => d.id === id)?.nome;
    setVagas(Math.min(VAGAS_PADRAO, nome ? LIMITES_DEPARTAMENTO[nome] ?? 99 : 99));
  }

  function toggleCulto(id: number) {
    setCultosSel((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
    setRascunho((prev) => {
      if (!(id in prev)) return prev;
      const { [id]: _removido, ...resto } = prev;
      void _removido;
      return resto;
    });
  }

  function toggleVoluntario(cultoId: number, voluntarioId: number) {
    setRascunho((prev) => {
      const atuais = prev[cultoId] ?? [];
      if (atuais.includes(voluntarioId)) {
        return { ...prev, [cultoId]: atuais.filter((v) => v !== voluntarioId) };
      }
      if (atuais.length >= limiteMaximo) return prev; // limite do departamento
      return { ...prev, [cultoId]: [...atuais, voluntarioId] };
    });
  }

  /** Valida regras e grava as escalas (um registro por culto selecionado) */
  async function persistir(selecao: Rascunho) {
    if (departamentoId === '' || cultosSelecionados.length === 0) {
      alert('Selecione o departamento e ao menos um culto.');
      return;
    }

    for (const culto of cultosSelecionados) {
      const ids = selecao[culto.id] ?? [];
      if (ids.length > limiteMaximo) {
        alert(`Limite excedido para ${deptSelecionado?.nome} em ${culto.nome}. Máximo de ${limiteMaximo} pessoas.`);
        return;
      }
      if (ids.some((id) => calcularBloqueio(id, culto, ctx, selecao))) {
        alert(`Um ou mais voluntários de "${culto.nome}" (${formatarDiaMes(culto.data)}) não cumprem as regras de escala.`);
        return;
      }
    }

    if (!editEscalaId && cultosSelecionados.every((c) => (selecao[c.id] ?? []).length === 0)) {
      alert('Selecione voluntários para ao menos um culto.');
      return;
    }

    setSalvando(true);
    const supabase = createClient();

    try {
      const avisos: string[] = [];
      let gravadas = 0;

      for (const culto of cultosSelecionados) {
        const ids = Array.from(new Set(selecao[culto.id] ?? []));
        const rotulo = `${culto.nome} (${formatarDiaMes(culto.data)})`;

        if (ids.length === 0) {
          avisos.push(`${rotulo}: nenhum voluntário disponível/selecionado`);
          continue;
        }

        let escalaId: number;

        if (editEscalaId) {
          escalaId = editEscalaId;
          const { error: errU } = await supabase
            .from('escalas')
            .update({ observacoes: observacoes || null })
            .eq('id', escalaId);
          if (errU) throw errU;
          const { error: errD } = await supabase
            .from('escala_voluntarios')
            .delete()
            .eq('escala_id', escalaId);
          if (errD) throw errD;
        } else {
          if (escalasExistentes.has(culto.id)) {
            avisos.push(`${rotulo}: já existe escala deste departamento`);
            continue;
          }
          const { data: nova, error: erroEscala } = await supabase
            .from('escalas')
            .insert({
              data_hora: culto.data,
              culto_id: culto.id,
              departamento_id: departamentoId,
              observacoes: observacoes || null,
            })
            .select('id')
            .single();
          if (erroEscala || !nova) throw erroEscala ?? new Error('Falha ao criar escala');
          escalaId = nova.id;
        }

        const { error: erroVinculos } = await supabase
          .from('escala_voluntarios')
          .insert(ids.map((voluntario_id) => ({ escala_id: escalaId, voluntario_id })));
        if (erroVinculos) throw erroVinculos;
        gravadas++;
      }

      alert(
        (editEscalaId ? 'Escala atualizada!' : `${gravadas} escala(s) criada(s)!`) +
          (avisos.length ? `\n\nAvisos:\n• ${avisos.join('\n• ')}` : '')
      );
      router.push('/');
      router.refresh();
    } catch (error) {
      console.error(error);
      alert('Erro ao salvar escala.');
    } finally {
      setSalvando(false);
    }
  }

  /** Escala rápida: o sistema escolhe os voluntários disponíveis mais folgados */
  async function escalaRapida() {
    if (departamentoId === '' || cultosSelecionados.length === 0) {
      alert('Selecione o departamento e os cultos para gerar a escala rápida.');
      return;
    }

    const alvo = cultosSelecionados.filter((c) => !escalasExistentes.has(c.id));
    if (alvo.length === 0) {
      alert('Todos os cultos selecionados já possuem escala deste departamento.');
      return;
    }

    const quantidade = Math.max(1, Math.min(vagas, limiteMaximo));
    const gerado = gerarEscalaRapida({ cultos: alvo, voluntarios, ctx, vagas: quantidade });
    setRascunho(gerado);

    const resumo = alvo
      .map((c) => {
        const nomes = (gerado[c.id] ?? [])
          .map((id) => voluntarios.find((v) => v.id === id)?.nome)
          .filter(Boolean)
          .join(', ');
        return `• ${c.nome} (${formatarDiaMes(c.data)}): ${nomes || 'ninguém disponível'}`;
      })
      .join('\n');

    if (!confirm(`Escala rápida gerada:\n\n${resumo}\n\nSalvar agora? (Cancelar mantém a seleção para você revisar.)`)) {
      return;
    }
    await persistir(gerado);
  }

  if (initialLoading) return <div className="p-8 text-gray-500">Carregando dados da escala...</div>;

  return (
    <div className="flex flex-col gap-8 w-full max-w-7xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold text-gray-900 tracking-tight">
          {editId ? 'Editar Escala' : 'Criar Nova Escala'}
        </h1>
        <p className="text-gray-500">
          {editId
            ? 'Altere os voluntários da escala'
            : 'Escolha o departamento, um ou mais cultos e os voluntários disponíveis'}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Lado Esquerdo: Seleção e Informações */}
        <div className="bg-white border border-gray-200 rounded-2xl p-8 flex flex-col gap-6 w-full lg:max-w-md shrink-0 shadow-sm">
          {/* Departamento */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">
              Departamento <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              <select
                value={departamentoId}
                onChange={(e) => trocarDepartamento(Number(e.target.value) || '')}
                disabled={!!editId}
                className="w-full border border-gray-200 rounded-lg pl-4 pr-9 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-gray-200 appearance-none disabled:bg-gray-50"
              >
                <option value="">Selecione o departamento...</option>
                {departamentos.map((d) => (
                  <option key={d.id} value={d.id}>{d.nome}</option>
                ))}
              </select>
            </div>
            {departamentos.length === 0 && (
              <p className="text-xs text-amber-600">
                Você ainda não foi vinculado a nenhum departamento. Peça ao administrador.
              </p>
            )}
            {equipeReduzida && departamentoId !== '' && !loadingValidacao && (
              <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-700 flex items-center gap-1 self-start">
                <Info size={10} />
                Equipe reduzida: regra de cultos seguidos ignorada
              </span>
            )}
          </div>

          {/* Cultos (múltipla seleção) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-700">
                {editId ? 'Culto' : 'Cultos'} <span className="text-red-500">*</span>
              </label>
              {!editId && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
                  {cultosSel.length} selecionado(s)
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
              {cultosListados.length === 0 && (
                <p className="text-sm text-gray-400">Nenhum culto futuro cadastrado.</p>
              )}
              {cultosListados.map((c) => {
                const jaTem = !editId && escalasExistentes.has(c.id);
                const marcado = cultosSel.includes(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm transition-all ${
                      marcado ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-100 hover:bg-gray-50'
                    } ${jaTem || departamentoId === '' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    <input
                      type="checkbox"
                      checked={marcado}
                      disabled={!!editId || jaTem || departamentoId === ''}
                      onChange={() => toggleCulto(c.id)}
                      className="w-4 h-4 rounded border-gray-300 accent-gray-900"
                    />
                    <Church size={14} className="text-gray-400 shrink-0" />
                    <span className="flex flex-col min-w-0">
                      <span className="font-semibold text-gray-900 truncate">{c.nome}</span>
                      <span className="text-xs text-gray-500">
                        {nomeDiaSemana(c.data)}, {formatarData(c.data)} às {extrairHora(c.data)}
                        {jaTem && ' · escala já criada'}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Escala rápida */}
          {!editId && (
            <div className="flex flex-col gap-3 bg-amber-50/60 border border-amber-100 rounded-xl p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Zap size={16} className="text-amber-500" />
                Escala rápida
              </div>
              <p className="text-xs text-gray-500">
                O sistema escolhe, entre os voluntários disponíveis, os que estão há mais tempo sem serem escalados.
              </p>
              <div className="flex items-end gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-gray-600">Vagas por culto</label>
                  <input
                    type="number"
                    min={1}
                    max={limiteMaximo === 99 ? 20 : limiteMaximo}
                    value={vagas}
                    onChange={(e) => setVagas(Number(e.target.value) || 1)}
                    className="w-20 border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
                  />
                </div>
                <button
                  onClick={escalaRapida}
                  disabled={salvando || loadingValidacao || departamentoId === '' || cultosSel.length === 0}
                  className="flex-1 flex items-center justify-center gap-2 bg-amber-500 text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-amber-600 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Zap size={16} />
                  Gerar escala rápida
                </button>
              </div>
            </div>
          )}

          {/* Observações */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-gray-700">Observações</label>
            <textarea
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Adicione observações..."
              rows={3}
              className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 resize-none focus:outline-none focus:ring-2 focus:ring-gray-200"
            />
          </div>

          {/* Botões */}
          <div className="flex gap-3 pt-1">
            <button
              onClick={() => persistir(rascunho)}
              disabled={salvando}
              className="flex-1 bg-gray-900 text-white text-sm font-semibold py-3 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {salvando ? 'Salvando...' : editId ? 'Atualizar' : 'Salvar'}
            </button>
            <button
              onClick={() => router.push('/')}
              className="flex-1 bg-gray-100 text-gray-700 text-sm font-semibold py-3 rounded-xl hover:bg-gray-200 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>

        {/* Lado Direito: voluntários por culto */}
        <div className="flex-1 w-full flex flex-col gap-6">
          {loadingValidacao && (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 py-16 flex flex-col items-center justify-center shadow-sm">
              <Loader2 size={32} className="animate-spin text-gray-300 mb-3" />
              <p className="text-sm font-medium text-gray-500">Analisando histórico e disponibilidade...</p>
            </div>
          )}

          {!loadingValidacao && (departamentoId === '' || cultosSelecionados.length === 0) && (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 py-16 flex flex-col items-center justify-center shadow-sm">
              <Users size={32} className="text-gray-300 mb-2" />
              <p className="text-sm text-gray-400 text-center">
                Selecione um departamento e um ou mais cultos para escolher os voluntários
              </p>
            </div>
          )}

          {!loadingValidacao &&
            departamentoId !== '' &&
            cultosSelecionados.map((culto) => {
              const selecionados = rascunho[culto.id] ?? [];
              const limiteAtingido = selecionados.length >= limiteMaximo;

              const lista = voluntarios
                .map((vol) => ({
                  vol,
                  bloqueio: calcularBloqueio(vol.id, culto, ctx, rascunho),
                  ultima: ultimaEscala(vol.id, culto, ctx, rascunho),
                }))
                .sort(
                  (a, b) =>
                    Number(!!a.bloqueio) - Number(!!b.bloqueio) ||
                    (a.ultima ?? '').localeCompare(b.ultima ?? '') ||
                    a.vol.nome.localeCompare(b.vol.nome)
                );

              return (
                <div key={culto.id} className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="text-lg font-bold text-gray-900">{formatarCulto(culto)}</h2>
                      <p className="text-sm text-gray-500">Voluntários disponíveis do departamento</p>
                    </div>
                    {limiteMaximo < 99 && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${limiteAtingido ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {selecionados.length}/{limiteMaximo} selecionados
                      </span>
                    )}
                  </div>

                  {lista.length === 0 ? (
                    <div className="py-10 flex flex-col items-center justify-center border-2 border-dashed border-gray-100 rounded-2xl bg-gray-50/50">
                      <Users size={28} className="text-gray-300 mb-2" />
                      <p className="text-sm text-gray-400">Nenhum voluntário neste departamento</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {lista.map(({ vol, bloqueio, ultima }) => {
                        const marcado = selecionados.includes(vol.id);
                        const desabilitado = !marcado && (!!bloqueio || limiteAtingido);

                        return (
                          <label
                            key={vol.id}
                            className={`flex items-center gap-3 py-3 px-4 rounded-xl border transition-all ${
                              marcado ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-100 hover:bg-gray-50'
                            } ${desabilitado ? 'opacity-50 cursor-not-allowed bg-gray-100' : 'cursor-pointer'}`}
                          >
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => !desabilitado && toggleVoluntario(culto.id, vol.id)}
                              disabled={desabilitado}
                              className="w-4 h-4 rounded border-gray-300 accent-gray-900 shrink-0"
                            />
                            <VoluntarioAvatar
                              nome={vol.nome}
                              fotoUrl={vol.foto_url}
                              telefone={vol.telefone}
                              size="sm"
                            />
                            <div className="flex flex-col flex-1 min-w-0">
                              <span className="text-sm text-gray-900 font-semibold truncate">{vol.nome}</span>

                              <span className="flex items-center gap-1 text-[11px] text-gray-500 mt-0.5">
                                <History size={10} />
                                {ultima ? `Última escala: ${formatarData(ultima)}` : 'Nunca escalado'}
                              </span>

                              {bloqueio && (
                                <span className="flex items-center gap-1 text-red-500 text-[10px] font-bold mt-0.5">
                                  <AlertCircle size={10} />
                                  {bloqueio.mensagem}
                                </span>
                              )}
                              {!bloqueio && limiteAtingido && !marcado && (
                                <span className="text-[10px] text-gray-400 italic">Limite atingido</span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export default function NovaEscalaPage() {
  return (
    <Suspense fallback={<div className="p-8">Carregando...</div>}>
      <EscalaForm />
    </Suspense>
  );
}
