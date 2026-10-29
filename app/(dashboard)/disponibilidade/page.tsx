'use client';

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CalendarCheck, Church, Loader2, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { usePerfil } from '@/components/perfil-provider';
import type { Culto, MinhaEscala } from '@/lib/types/database';
import {
  agoraBrasilia,
  chaveOrdenavel,
  extrairHora,
  formatarData,
  nomeDiaSemana,
} from '@/lib/datas';

export default function DisponibilidadePage() {
  const { voluntarioId } = usePerfil();
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [indisponiveis, setIndisponiveis] = useState<Set<number>>(new Set());
  const [escalados, setEscalados] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [salvandoId, setSalvandoId] = useState<number | null>(null);

  useEffect(() => {
    async function carregar() {
      if (!voluntarioId) {
        setLoading(false);
        return;
      }
      const supabase = createClient();
      // Cultos, minhas respostas e minhas escalas são independentes — rodam juntos
      const [cultosRes, dispRes, escalasRes] = await Promise.all([
        supabase.from('cultos').select('*').order('data', { ascending: true }),
        supabase.from('disponibilidades').select('culto_id, disponivel').eq('voluntario_id', voluntarioId),
        supabase.rpc('fn_minhas_escalas'),
      ]);

      setCultos((cultosRes.data ?? []) as Culto[]);
      setIndisponiveis(
        new Set(
          ((dispRes.data ?? []) as { culto_id: number; disponivel: boolean }[])
            .filter((d) => !d.disponivel)
            .map((d) => d.culto_id)
        )
      );
      setEscalados(
        new Set(
          ((escalasRes.data ?? []) as MinhaEscala[])
            .map((e) => e.culto_id)
            .filter((id): id is number => id != null)
        )
      );
      setLoading(false);
    }
    carregar();
  }, [voluntarioId]);

  const futuros = useMemo(() => {
    const agora = agoraBrasilia();
    return cultos.filter((c) => chaveOrdenavel(c.data) >= agora);
  }, [cultos]);

  async function alternar(culto: Culto) {
    if (!voluntarioId) return;
    const disponivelAgora = !indisponiveis.has(culto.id);
    const novoValor = !disponivelAgora;

    setSalvandoId(culto.id);
    const supabase = createClient();
    const { error } = await supabase
      .from('disponibilidades')
      .upsert(
        { voluntario_id: voluntarioId, culto_id: culto.id, disponivel: novoValor, atualizado_em: new Date().toISOString() },
        { onConflict: 'voluntario_id,culto_id' }
      );
    setSalvandoId(null);

    if (error) {
      alert('Não foi possível salvar sua disponibilidade.');
      return;
    }
    setIndisponiveis((prev) => {
      const novo = new Set(prev);
      if (novoValor) novo.delete(culto.id);
      else novo.add(culto.id);
      return novo;
    });
  }

  return (
    <div className="flex flex-col gap-8 w-full max-w-4xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Minha Disponibilidade</h1>
        <p className="text-gray-500">
          Informe em quais cultos você pode servir. Se você não responder, consideramos que está{' '}
          <strong>disponível</strong>.
        </p>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Carregando cultos...
        </div>
      )}

      {!loading && !voluntarioId && (
        <p className="text-sm text-amber-600">Seu cadastro de voluntário não foi encontrado.</p>
      )}

      {!loading && voluntarioId && futuros.length === 0 && (
        <p className="text-sm text-gray-400">Nenhum culto futuro cadastrado.</p>
      )}

      <div className="flex flex-col gap-3">
        {futuros.map((culto) => {
          const disponivel = !indisponiveis.has(culto.id);
          const escalado = escalados.has(culto.id);
          const salvando = salvandoId === culto.id;

          return (
            <div
              key={culto.id}
              className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                  <Church size={18} className="text-gray-500" />
                </div>
                <div className="flex flex-col min-w-0">
                  <p className="text-sm font-bold text-gray-900 truncate">{culto.nome}</p>
                  <p className="text-xs text-gray-500">
                    {nomeDiaSemana(culto.data)}, {formatarData(culto.data)} às {extrairHora(culto.data)}
                  </p>
                </div>
              </div>

              {escalado ? (
                <span className="flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-blue-50 px-3 py-1.5 rounded-full shrink-0">
                  <CalendarCheck size={14} /> Você está escalado
                </span>
              ) : (
                <button
                  onClick={() => alternar(culto)}
                  disabled={salvando}
                  className={`flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                    disponivel
                      ? 'bg-green-50 text-green-700 hover:bg-green-100'
                      : 'bg-red-50 text-red-600 hover:bg-red-100'
                  }`}
                  aria-label={disponivel ? 'Marcar como indisponível' : 'Marcar como disponível'}
                >
                  {salvando ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : disponivel ? (
                    <CheckCircle2 size={14} />
                  ) : (
                    <XCircle size={14} />
                  )}
                  {disponivel ? 'Disponível' : 'Indisponível'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

