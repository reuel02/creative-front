/**
 * lib/auth/perfil.ts
 *
 * Carrega o perfil (papel de acesso) do usuário logado — apenas server-side.
 * Memoizado por requisição com cache() do React: layout e página compartilham
 * o mesmo resultado sem repetir consultas.
 */

import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { PerfilAtual, Role } from '@/lib/permissoes';

export interface ContextoUsuario {
  /** id do usuário autenticado (null = sem sessão) */
  uid: string | null;
  /** null quando não há sessão */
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

    let p = perfilRes.data;

    // Se o usuário já existe no Supabase Auth mas ainda não tem linha em creative.perfis,
    // cria automaticamente como voluntário com perfil_completo = false para passar pelo primeiro acesso
    if (!p) {
      const admin = createAdminClient();
      const { data: authUser } = await admin.auth.admin.getUserById(uid);
      const user = authUser?.user;
      const metaNome = (
        user?.user_metadata?.nome ||
        user?.user_metadata?.full_name ||
        user?.user_metadata?.name ||
        ''
      ).trim();

      const { data: criado } = await admin
        .from('perfis')
        .upsert(
          {
            user_id: uid,
            nome: metaNome,
            email: user?.email ?? null,
            role: 'voluntario',
            perfil_completo: false,
          },
          { onConflict: 'user_id' }
        )
        .select('nome, email, role, perfil_completo')
        .single();

      p = criado ?? {
        nome: metaNome,
        email: user?.email ?? '',
        role: 'voluntario',
        perfil_completo: false,
      };
    }

    const role = (p.role as Role) || 'voluntario';
    const voluntarioId = volRes.data?.id ?? null;

    // Voluntários precisam ter concluído o primeiro acesso E ter registro em creative.voluntarios
    const perfilCompleto =
      role === 'voluntario'
        ? Boolean(p.perfil_completo && voluntarioId !== null)
        : Boolean(p.perfil_completo);

    return {
      uid,
      perfil: {
        userId: uid,
        nome: p.nome ?? '',
        email: p.email ?? '',
        role,
        perfilCompleto,
        departamentosLiderados: (lideresRes.data ?? []).map(
          (l: { departamento_id: number }) => l.departamento_id
        ),
        voluntarioId,
      },
    };
  } catch (error) {
    console.error('Erro ao carregar perfil do usuário:', error);
    return { uid: null, perfil: null };
  }
});
