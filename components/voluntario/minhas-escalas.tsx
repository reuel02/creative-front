'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CalendarClock, CalendarCheck, Church, History, Loader2, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { MinhaEscala } from '@/lib/types/database';
import { chaveOrdenavel, formatarData, extrairHora, nomeDiaSemana } from '@/lib/datas';

interface Props {
  escalas: MinhaEscala[];
  /** Agora em Brasília, 'YYYY-MM-DDTHH:MM' */
  agora: string;
  nome: string;
}

function CartaoEscala({
  escala,
  futura,
  cancelando,
  onCancelar,
}: {
  escala: MinhaEscala;
  futura: boolean;
  cancelando: boolean;
  onCancelar: (e: MinhaEscala) => void;
}) {
  return (
    <div
      className={`bg-white border rounded-2xl p-5 flex flex-col gap-3 shadow-sm ${
        futura ? 'border-gray-200' : 'border-gray-100 opacity-70'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
            <Church size={18} className="text-gray-500" />
          </div>
          <div className="flex flex-col min-w-0">
            <p className="text-sm font-bold text-gray-900 truncate">{escala.culto_nome}</p>
            <p className="text-xs text-gray-500">
              {nomeDiaSemana(escala.data_hora)}, {formatarData(escala.data_hora)} às{' '}
              {extrairHora(escala.data_hora)}
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full uppercase tracking-wide shrink-0">
          {escala.departamento_nome}
        </span>
      </div>

      {futura && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-gray-50">
          <button
            onClick={() => onCancelar(escala)}
            disabled={!escala.pode_cancelar || cancelando}
            className="flex items-center justify-center gap-2 text-sm font-semibold py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {cancelando ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}
            Cancelar minha participação
          </button>
          {!escala.pode_cancelar && escala.motivo_bloqueio && (
            <p className="text-[11px] text-gray-400 text-center">{escala.motivo_bloqueio}</p>
          )}
        </div>
      )}
    </div>
  );
}

export default function MinhasEscalas({ escalas, agora, nome }: Props) {
  const router = useRouter();
  const [cancelandoId, setCancelandoId] = useState<number | null>(null);

  const futuras = escalas
    .filter((e) => chaveOrdenavel(e.data_hora) >= agora)
    .sort((a, b) => a.data_hora.localeCompare(b.data_hora));
  const passadas = escalas
    .filter((e) => chaveOrdenavel(e.data_hora) < agora)
    .sort((a, b) => b.data_hora.localeCompare(a.data_hora))
    .slice(0, 6);

  async function cancelar(escala: MinhaEscala) {
    if (
      !confirm(
        `Cancelar sua participação em "${escala.culto_nome}" (${formatarData(escala.data_hora)})?\n\nO líder será responsável por escalar outro voluntário.`
      )
    ) {
      return;
    }
    setCancelandoId(escala.escala_id);
    const supabase = createClient();
    const { error } = await supabase.rpc('fn_cancelar_escala', { p_escala: escala.escala_id });
    setCancelandoId(null);

    if (error) {
      alert(error.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-8 w-full max-w-5xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
          Olá{nome ? `, ${nome.split(' ')[0]}` : ''}!
        </h1>
        <p className="text-gray-500">Veja os dias em que você está escalado</p>
      </div>

      <Link
        href="/disponibilidade"
        className="flex items-center gap-3 bg-gray-900 text-white rounded-2xl px-5 py-4 hover:bg-gray-800 transition-colors self-start"
      >
        <CalendarCheck size={20} />
        <span className="text-sm font-semibold">Informar minha disponibilidade nos cultos</span>
      </Link>

      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
          <CalendarClock size={18} /> Próximas escalas
        </h2>
        {futuras.length === 0 ? (
          <p className="text-sm text-gray-400">
            Você ainda não está escalado. Mantenha sua disponibilidade em dia para que o líder possa te escalar.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {futuras.map((e) => (
              <CartaoEscala
                key={e.escala_id}
                escala={e}
                futura
                cancelando={cancelandoId === e.escala_id}
                onCancelar={cancelar}
              />
            ))}
          </div>
        )}
        <p className="text-xs text-gray-400">
          Cancelamentos só são permitidos com 3 dias de antecedência e se houver outro voluntário disponível.
        </p>
      </section>

      {passadas.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-gray-900">
            <History size={18} /> Escalas anteriores
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {passadas.map((e) => (
              <CartaoEscala
                key={e.escala_id}
                escala={e}
                futura={false}
                cancelando={false}
                onCancelar={cancelar}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

