'use client';

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Church, CalendarCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Culto, MinhaEscala } from '@/lib/types/database';
import { extrairHora, formatarData, nomeDiaSemana } from '@/lib/datas';

const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const pad = (n: number) => String(n).padStart(2, '0');

export default function CronogramaPage() {
  const hoje = new Date();
  const [mes, setMes] = useState(hoje.getMonth() + 1);
  const [ano, setAno] = useState(hoje.getFullYear());
  const [cultos, setCultos] = useState<Culto[]>([]);
  const [minhas, setMinhas] = useState<Map<number, string>>(new Map());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function carregar() {
      setLoading(true);
      const supabase = createClient();
      const proximoMes = mes === 12 ? 1 : mes + 1;
      const proximoAno = mes === 12 ? ano + 1 : ano;

      const [cultosRes, escalasRes] = await Promise.all([
        supabase
          .from('cultos')
          .select('*')
          .gte('data', `${ano}-${pad(mes)}-01T00:00:00`)
          .lt('data', `${proximoAno}-${pad(proximoMes)}-01T00:00:00`)
          .order('data', { ascending: true }),
        supabase.rpc('fn_minhas_escalas'),
      ]);

      setCultos((cultosRes.data ?? []) as Culto[]);
      const mapa = new Map<number, string>();
      for (const e of (escalasRes.data ?? []) as MinhaEscala[]) {
        if (e.culto_id != null) mapa.set(e.culto_id, e.departamento_nome);
      }
      setMinhas(mapa);
      setLoading(false);
    }
    carregar();
  }, [mes, ano]);

  function mudarMes(delta: number) {
    const novo = mes + delta;
    if (novo < 1) { setMes(12); setAno((a) => a - 1); }
    else if (novo > 12) { setMes(1); setAno((a) => a + 1); }
    else setMes(novo);
  }

  return (
    <div className="flex flex-col gap-8 w-full max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Cronograma de Cultos</h1>
          <p className="text-gray-500">Todos os cultos do mês</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button onClick={() => mudarMes(-1)} className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50" aria-label="Mês anterior">
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-semibold text-gray-900 min-w-36 text-center">
            {MESES[mes - 1]} {ano}
          </span>
          <button onClick={() => mudarMes(1)} className="p-1.5 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50" aria-label="Próximo mês">
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {loading && <p className="text-sm text-gray-400">Carregando cultos...</p>}
      {!loading && cultos.length === 0 && (
        <p className="text-sm text-gray-400">Nenhum culto cadastrado para {MESES[mes - 1]}.</p>
      )}

      <div className="flex flex-col gap-3">
        {cultos.map((c) => {
          const meuDept = minhas.get(c.id);
          return (
            <div
              key={c.id}
              className={`border rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm ${
                meuDept ? 'bg-blue-50/50 border-blue-200' : 'bg-white border-gray-200'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
                  <Church size={18} className="text-gray-500" />
                </div>
                <div className="flex flex-col min-w-0">
                  <p className="text-sm font-bold text-gray-900 truncate">{c.nome}</p>
                  <p className="text-xs text-gray-500">
                    {nomeDiaSemana(c.data)}, {formatarData(c.data)} às {extrairHora(c.data)}
                  </p>
                </div>
              </div>
              {meuDept && (
                <span className="flex items-center gap-1.5 text-xs font-bold text-blue-600 bg-white border border-blue-100 px-3 py-1.5 rounded-full shrink-0">
                  <CalendarCheck size={14} /> Escalado · {meuDept}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

