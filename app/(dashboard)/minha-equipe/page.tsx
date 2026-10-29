'use client';

import { useEffect, useState } from 'react';
import { Mail, ShieldCheck, Users, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { MinhaEquipe } from '@/lib/types/database';
import VoluntarioAvatar from '@/components/voluntario-avatar';

export default function MinhaEquipePage() {
  const [equipes, setEquipes] = useState<MinhaEquipe[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function carregar() {
      try {
        const res = await fetch('/api/minha-equipe');
        if (res.ok) {
          const json = await res.json();
          setEquipes((json.equipes ?? []) as MinhaEquipe[]);
          setLoading(false);
          return;
        }
      } catch {
        // Fallback para RPC caso o endpoint falhe
      }

      const supabase = createClient();
      const { data } = await supabase.rpc('fn_minha_equipe');
      setEquipes((data ?? []) as MinhaEquipe[]);
      setLoading(false);
    }
    carregar();
  }, []);

  return (
    <div className="flex flex-col gap-8 w-full max-w-4xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Minha Equipe</h1>
        <p className="text-gray-500">Seu departamento, seu líder e os colegas de equipe</p>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Carregando...
        </div>
      )}

      {!loading && equipes.length === 0 && (
        <p className="text-sm text-gray-400">Você ainda não está vinculado a nenhum departamento.</p>
      )}

      {equipes.map((eq) => (
        <div key={eq.departamento_id} className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm flex flex-col gap-5">
          <h2 className="text-lg font-bold text-gray-900">{eq.departamento_nome}</h2>

          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider">
              <ShieldCheck size={14} /> {eq.lideres.length > 1 ? 'Líderes' : 'Líder'}
            </p>
            {eq.lideres.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum líder definido ainda.</p>
            ) : (
              eq.lideres.map((l) => (
                <div
                  key={l.email ?? l.nome}
                  className="flex items-center gap-3 bg-blue-50/60 border border-blue-100 rounded-xl px-4 py-3"
                >
                  <VoluntarioAvatar nome={l.nome || 'Líder'} fotoUrl={l.foto_url} size="md" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-sm font-semibold text-gray-900 truncate">{l.nome || 'Líder'}</span>
                    {l.email && (
                      <a
                        href={`mailto:${l.email}`}
                        className="flex items-center gap-1.5 text-xs text-blue-600 hover:underline truncate"
                      >
                        <Mail size={12} /> {l.email}
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex flex-col gap-2">
            <p className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider">
              <Users size={14} /> Equipe ({eq.membros.length})
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {eq.membros.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 bg-gray-50 border border-gray-100 rounded-xl px-4 py-2.5"
                >
                  <VoluntarioAvatar
                    nome={m.nome}
                    fotoUrl={m.foto_url}
                    telefone={m.telefone}
                    size="sm"
                  />
                  <span className="text-sm font-medium text-gray-900 truncate">{m.nome}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
