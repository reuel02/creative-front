/**
 * app/api/minha-equipe/route.ts
 *
 * GET /api/minha-equipe
 *
 * Retorna os departamentos do voluntário logado com seus respectivos líderes
 * e colegas de equipe, incluindo a foto de perfil (`foto_url`) de cada pessoa.
 */

import { NextResponse } from 'next/server';
import { getContexto } from '@/lib/auth/perfil';
import { createAdminClient } from '@/lib/supabase/admin';
import type { MinhaEquipe } from '@/lib/types/database';

export async function GET() {
  const { uid, perfil } = await getContexto();
  if (!uid || !perfil) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();

    // Descobre os departamentos do voluntário logado
    let voluntarioId = perfil.voluntarioId;
    if (!voluntarioId) {
      const { data: v } = await admin
        .from('voluntarios')
        .select('id')
        .eq('user_id', uid)
        .maybeSingle();
      voluntarioId = v?.id ?? null;
    }

    if (!voluntarioId) {
      return NextResponse.json({ equipes: [] });
    }

    const { data: meusDepts } = await admin
      .from('voluntario_departamentos')
      .select('departamento_id, departamentos(id, nome)')
      .eq('voluntario_id', voluntarioId);

    const deptList = (meusDepts ?? [])
      .map((r: unknown) => {
        const row = r as { departamentos: { id: number; nome: string } | null };
        return row.departamentos;
      })
      .filter((d): d is { id: number; nome: string } => Boolean(d))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    if (deptList.length === 0) {
      return NextResponse.json({ equipes: [] });
    }

    const deptIds = deptList.map((d) => d.id);

    const [lideresRes, membrosRes] = await Promise.all([
      admin
        .from('lider_departamentos')
        .select('departamento_id, user_id')
        .in('departamento_id', deptIds),
      admin
        .from('voluntario_departamentos')
        .select('departamento_id, voluntarios!inner(id, nome, cargo, telefone, ativo, user_id)')
        .in('departamento_id', deptIds)
        .eq('voluntarios.ativo', true),
    ]);

    const liderUserIds = Array.from(
      new Set((lideresRes.data ?? []).map((l: { user_id: string }) => l.user_id))
    );

    const [perfisLideresRes, volsLideresRes] = liderUserIds.length
      ? await Promise.all([
          admin.from('perfis').select('user_id, nome, email').in('user_id', liderUserIds),
          admin.from('voluntarios').select('user_id, telefone').in('user_id', liderUserIds),
        ])
      : [{ data: [] }, { data: [] }];

    const perfilPorUid = new Map<string, { nome: string; email: string | null }>();
    for (const p of (perfisLideresRes.data ?? []) as { user_id: string; nome: string; email: string | null }[]) {
      perfilPorUid.set(p.user_id, { nome: p.nome, email: p.email });
    }

    const fotoPorUid = new Map<string, string | null>();
    for (const v of (volsLideresRes.data ?? []) as { user_id: string | null; telefone: string | null }[]) {
      if (v.user_id && v.telefone?.startsWith('http')) {
        fotoPorUid.set(v.user_id, v.telefone);
      }
    }

    const equipes: MinhaEquipe[] = deptList.map((dept) => {
      const lideres = ((lideresRes.data ?? []) as { departamento_id: number; user_id: string }[])
        .filter((l) => l.departamento_id === dept.id)
        .map((l) => {
          const info = perfilPorUid.get(l.user_id);
          return {
            nome: info?.nome || 'Líder',
            email: info?.email ?? null,
            foto_url: fotoPorUid.get(l.user_id) ?? null,
          };
        })
        .sort((a, b) => a.nome.localeCompare(b.nome));

      const membros = ((membrosRes.data ?? []) as unknown as {
        departamento_id: number;
        voluntarios: { id: number; nome: string; cargo: string; telefone: string | null };
      }[])
        .filter((m) => m.departamento_id === dept.id)
        .map((m) => ({
          id: m.voluntarios.id,
          nome: m.voluntarios.nome,
          cargo: m.voluntarios.cargo,
          foto_url: m.voluntarios.telefone?.startsWith('http') ? m.voluntarios.telefone : null,
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome));

      return {
        departamento_id: dept.id,
        departamento_nome: dept.nome,
        lideres,
        membros,
      };
    });

    return NextResponse.json({ equipes });
  } catch (error) {
    console.error('Erro em /api/minha-equipe:', error);
    return NextResponse.json({ error: 'Erro ao carregar equipe' }, { status: 500 });
  }
}

