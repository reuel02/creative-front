/**
 * lib/auth/perfil.ts
 *
 * Carrega o perfil (papel de acesso) do usuário logado — apenas server-side.
 * Memoizado por requisição com cache() do React: layout e página compartilham
 * o mesmo resultado sem repetir consultas.
 */

import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { PerfilAtual, Role } from '@/lib/permissoes';

export interface ContextoUsuario {
  /** id do usuário autenticado (null = sem sessão) */
  uid: string | null;
  /** null quando há sessão mas o registro em creative.perfis não existe */
  perfil: PerfilAtual | null;
}

export const getContexto = cache(async (): Promise<ContextoUsuario> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const uid = data?.claims?.sub ?? null;
    if (!uid) return { uid: null, perfil: null };

    const [perfilRes, lideresRes, volRes] = await Promise.all([
      supabase
        .from('perfis')
        .select('nome, email, role, perfil_completo')
        .eq('user_id', uid)
        .maybeSingle(),
      supabase.from('lider_departamentos').select('departamento_id').eq('user_id', uid),
      supabase.from('voluntarios').select('id').eq('user_id', uid).maybeSingle(),
    ]);

    const p = perfilRes.data;
    if (!p) return { uid, perfil: null };

    return {
      uid,
      perfil: {
        userId: uid,
        nome: p.nome ?? '',
        email: p.email ?? '',
        role: p.role as Role,
        perfilCompleto: !!p.perfil_completo,
        departamentosLiderados: (lideresRes.data ?? []).map(
          (l: { departamento_id: number }) => l.departamento_id
        ),
        voluntarioId: volRes.data?.id ?? null,
      },
    };
  } catch (error) {
    console.error('Erro ao carregar perfil do usuário:', error);
    return { uid: null, perfil: null };
  }
});

