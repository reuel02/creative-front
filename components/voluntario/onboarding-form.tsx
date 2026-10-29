'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, UserCheck } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

const MAX_DEPARTAMENTOS = 2;

interface Props {
  nomeInicial: string;
  departamentos: { id: number; nome: string }[];
}

export default function OnboardingForm({ nomeInicial, departamentos }: Props) {
  const router = useRouter();
  const [nome, setNome] = useState(nomeInicial);
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function alternar(id: number) {
    setSelecionados((prev) => {
      if (prev.includes(id)) return prev.filter((d) => d !== id);
      if (prev.length >= MAX_DEPARTAMENTOS) return prev;
      return [...prev, id];
    });
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!nome.trim()) return setErro('Informe seu nome.');
    if (selecionados.length < 1) return setErro('Escolha ao menos um departamento.');

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.rpc('fn_completar_perfil', {
      p_nome: nome.trim(),
      p_departamentos: selecionados,
    });

    if (error) {
      setErro(error.message);
      setLoading(false);
      return;
    }

    router.push('/');
    router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 font-sans">
      <form
        onSubmit={salvar}
        className="w-full max-w-lg bg-white border border-gray-200 rounded-3xl p-8 sm:p-10 shadow-sm flex flex-col gap-6"
      >
        <div className="flex flex-col gap-2">
          <div className="w-12 h-12 rounded-2xl bg-gray-900 text-white flex items-center justify-center">
            <UserCheck size={24} />
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">Bem-vindo ao Creative!</h1>
          <p className="text-sm text-gray-500">
            Configure seu perfil para que os líderes possam te escalar.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="nome" className="text-sm font-medium text-gray-700">
            Seu nome <span className="text-red-500">*</span>
          </label>
          <input
            id="nome"
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome completo"
            className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-gray-700">
              Onde você quer servir? <span className="text-red-500">*</span>
            </label>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">
              {selecionados.length}/{MAX_DEPARTAMENTOS}
            </span>
          </div>
          <p className="text-xs text-gray-400">Escolha até {MAX_DEPARTAMENTOS} departamentos.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {departamentos.map((d) => {
              const marcado = selecionados.includes(d.id);
              const desabilitado = !marcado && selecionados.length >= MAX_DEPARTAMENTOS;
              return (
                <label
                  key={d.id}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all ${
                    marcado ? 'border-gray-900 bg-gray-50 ring-1 ring-gray-900' : 'border-gray-100 hover:bg-gray-50'
                  } ${desabilitado ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={desabilitado}
                    onChange={() => alternar(d.id)}
                    className="w-4 h-4 rounded border-gray-300 accent-gray-900"
                  />
                  <span className="font-semibold text-gray-900">{d.nome}</span>
                </label>
              );
            })}
          </div>
        </div>

        {erro && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">{erro}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex items-center justify-center gap-2 bg-gray-900 text-white text-sm font-semibold py-3 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          Concluir cadastro
        </button>
      </form>
    </div>
  );
}

