'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { usePerfil } from '@/components/perfil-provider';
import { ROLE_LABEL, type Role } from '@/lib/permissoes';
import type { Departamento } from '@/lib/types/database';
import VoluntarioAvatar from '@/components/voluntario-avatar';

interface UsuarioLinha {
  user_id: string;
  nome: string;
  email: string | null;
  role: Role;
}

export default function UsuariosPage() {
  const eu = usePerfil();
  const souAdmin = eu.role === 'admin';

  const [usuarios, setUsuarios] = useState<UsuarioLinha[]>([]);
  const [departamentos, setDepartamentos] = useState<Pick<Departamento, 'id' | 'nome'>[]>([]);
  const [lideres, setLideres] = useState<Map<string, Set<number>>>(new Map());
  const [fotosPorUser, setFotosPorUser] = useState<Map<string, string | null>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState('');
  const [salvando, setSalvando] = useState<string | null>(null);

  useEffect(() => {
    async function carregar() {
      const supabase = createClient();
      const [usuariosRes, deptRes, lideresRes, volsRes] = await Promise.all([
        supabase.from('perfis').select('user_id, nome, email, role').order('nome'),
        supabase.from('departamentos').select('id, nome').order('nome'),
        supabase.from('lider_departamentos').select('user_id, departamento_id'),
        supabase.from('voluntarios').select('user_id, telefone'),
      ]);

      setUsuarios((usuariosRes.data ?? []) as UsuarioLinha[]);
      setDepartamentos((deptRes.data ?? []) as Pick<Departamento, 'id' | 'nome'>[]);

      const mapa = new Map<string, Set<number>>();
      for (const l of (lideresRes.data ?? []) as { user_id: string; departamento_id: number }[]) {
        if (!mapa.has(l.user_id)) mapa.set(l.user_id, new Set());
        mapa.get(l.user_id)!.add(l.departamento_id);
      }
      setLideres(mapa);

      const mapaFotos = new Map<string, string | null>();
      for (const v of (volsRes.data ?? []) as { user_id: string | null; telefone: string | null }[]) {
        if (v.user_id && v.telefone?.startsWith('http')) {
          mapaFotos.set(v.user_id, v.telefone);
        }
      }
      setFotosPorUser(mapaFotos);
      setLoading(false);
    }
    carregar();
  }, []);

  async function alterarPapel(u: UsuarioLinha, role: Role) {
    if (role === u.role) return;
    setSalvando(u.user_id);
    const supabase = createClient();
    const { error } = await supabase.from('perfis').update({ role }).eq('user_id', u.user_id);
    setSalvando(null);

    if (error) {
      alert(error.message);
      return;
    }
    setUsuarios((prev) => prev.map((x) => (x.user_id === u.user_id ? { ...x, role } : x)));
  }

  async function alternarDepartamento(u: UsuarioLinha, deptId: number) {
    const atuais = lideres.get(u.user_id) ?? new Set<number>();
    const jaLidera = atuais.has(deptId);

    setSalvando(u.user_id);
    const supabase = createClient();
    const { error } = jaLidera
      ? await supabase.from('lider_departamentos').delete().eq('user_id', u.user_id).eq('departamento_id', deptId)
      : await supabase.from('lider_departamentos').insert({ user_id: u.user_id, departamento_id: deptId });
    setSalvando(null);

    if (error) {
      alert(error.message);
      return;
    }
    setLideres((prev) => {
      const novo = new Map(prev);
      const set = new Set(novo.get(u.user_id) ?? []);
      if (jaLidera) set.delete(deptId);
      else set.add(deptId);
      novo.set(u.user_id, set);
      return novo;
    });
  }

  const filtrados = usuarios.filter((u) =>
    `${u.nome} ${u.email ?? ''}`.toLowerCase().includes(busca.toLowerCase())
  );

  const papeisDisponiveis = (Object.keys(ROLE_LABEL) as Role[]).filter(
    (r) => r !== 'admin' || souAdmin
  );

  return (
    <div className="flex flex-col gap-8 w-full max-w-5xl">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">Usuários e Acessos</h1>
        <p className="text-gray-500">
          Defina o papel de cada pessoa e os departamentos que cada líder de departamento gerencia.
        </p>
      </div>

      <input
        type="search"
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome ou e-mail..."
        className="border border-gray-200 rounded-lg px-4 py-2.5 text-sm text-gray-900 w-full max-w-md focus:outline-none focus:ring-2 focus:ring-gray-200"
      />

      {loading && (
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Loader2 size={16} className="animate-spin" /> Carregando usuários...
        </div>
      )}

      <div className="flex flex-col gap-3">
        {filtrados.map((u) => {
          const intocavel = u.role === 'admin' && !souAdmin; // só o admin altera administradores
          const deptsLider = lideres.get(u.user_id) ?? new Set<number>();

          return (
            <div key={u.user_id} className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <VoluntarioAvatar
                    nome={u.nome || u.email || 'U'}
                    fotoUrl={fotosPorUser.get(u.user_id) ?? null}
                    size="md"
                  />
                  <div className="flex flex-col min-w-0">
                    <p className="text-sm font-bold text-gray-900 truncate">{u.nome || '(sem nome)'}</p>
                    <p className="text-xs text-gray-500 truncate">{u.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {salvando === u.user_id && <Loader2 size={14} className="animate-spin text-gray-400" />}
                  <select
                    value={u.role}
                    disabled={intocavel || u.user_id === eu.userId}
                    onChange={(e) => alterarPapel(u, e.target.value as Role)}
                    className="border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-gray-200 disabled:bg-gray-50 disabled:text-gray-400"
                    title={u.user_id === eu.userId ? 'Você não pode alterar o seu próprio papel' : undefined}
                  >
                    {(papeisDisponiveis.includes(u.role) ? papeisDisponiveis : [...papeisDisponiveis, u.role]).map((r) => (
                      <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                    ))}
                  </select>
                </div>
              </div>

              {u.role === 'lider_departamento' && (
                <div className="flex flex-col gap-2 border-t border-gray-100 pt-4">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Departamentos que lidera</p>
                  <div className="flex flex-wrap gap-2">
                    {departamentos.map((d) => {
                      const ativo = deptsLider.has(d.id);
                      return (
                        <button
                          key={d.id}
                          onClick={() => alternarDepartamento(u, d.id)}
                          disabled={salvando === u.user_id}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                            ativo
                              ? 'bg-gray-900 text-white border-gray-900'
                              : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                          }`}
                        >
                          {d.nome}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
