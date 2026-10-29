/**
 * app/api/perfil/route.ts
 *
 * GET /api/perfil — Retorna dados completos do perfil do usuário autenticado
 *                   (nome, email, role, foto_url, criado_em, departamentos selecionados
 *                   e lista de todos os departamentos).
 * PUT /api/perfil — Atualiza nome de exibição, departamentos de interesse (até 2)
 *                   e foto de perfil, sincronizando creative.perfis, creative.voluntarios,
 *                   creative.voluntario_departamentos e auth.users.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getContexto } from '@/lib/auth/perfil';
import { createAdminClient } from '@/lib/supabase/admin';
import { ROLE_LABEL } from '@/lib/permissoes';

export async function GET() {
  const { uid, perfil } = await getContexto();
  if (!uid || !perfil) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const [authRes, perfilRowRes, volRes, deptsRes] = await Promise.all([
      admin.auth.admin.getUserById(uid),
      admin.from('perfis').select('nome, email, role, criado_em').eq('user_id', uid).maybeSingle(),
      admin.from('voluntarios').select('id, nome, telefone, cargo').eq('user_id', uid).maybeSingle(),
      admin.from('departamentos').select('id, nome').order('nome'),
    ]);

    const user = authRes.data?.user;
    const vol = volRes.data;

    let departamentosSelecionados: number[] = [];
    if (vol?.id) {
      const { data: vd } = await admin
        .from('voluntario_departamentos')
        .select('departamento_id')
        .eq('voluntario_id', vol.id);
      departamentosSelecionados = (vd ?? []).map((r: { departamento_id: number }) => r.departamento_id);
    }

    const fotoVol = vol?.telefone && vol.telefone.startsWith('http') ? vol.telefone : null;
    const fotoMeta = (user?.user_metadata?.avatar_url as string | undefined) || null;
    const foto_url = fotoVol || fotoMeta || null;

    const nomeExibicao =
      vol?.nome?.trim() ||
      perfilRowRes.data?.nome?.trim() ||
      (user?.user_metadata?.nome as string | undefined)?.trim() ||
      (user?.user_metadata?.full_name as string | undefined)?.trim() ||
      (user?.user_metadata?.name as string | undefined)?.trim() ||
      '';

    return NextResponse.json({
      id: uid,
      email: perfilRowRes.data?.email || user?.email || '',
      nome: nomeExibicao,
      role: perfil.role,
      role_label: ROLE_LABEL[perfil.role],
      criado_em: perfilRowRes.data?.criado_em || user?.created_at || null,
      foto_url,
      departamentos: departamentosSelecionados,
      todos_departamentos: deptsRes.data ?? [],
    });
  } catch (error) {
    console.error('Erro ao carregar dados do perfil:', error);
    return NextResponse.json({ error: 'Erro ao carregar perfil' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const { uid, perfil } = await getContexto();
  if (!uid || !perfil) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const nome = typeof body.nome === 'string' ? body.nome.trim() : '';
    const foto_url =
      typeof body.foto_url === 'string' && body.foto_url.startsWith('http')
        ? body.foto_url.trim()
        : body.foto_url === null
          ? null
          : undefined;

    const rawDepts: number[] = Array.isArray(body.departamentos)
      ? Array.from(new Set(body.departamentos.map((d: unknown) => Number(d)).filter((n: number) => Number.isInteger(n) && n > 0)))
      : [];

    if (!nome) {
      return NextResponse.json({ error: 'Informe seu nome de exibição.' }, { status: 400 });
    }

    if (rawDepts.length > 2) {
      return NextResponse.json(
        { error: 'Você pode selecionar no máximo 2 departamentos.' },
        { status: 400 }
      );
    }

    if (perfil.role === 'voluntario' && rawDepts.length < 1) {
      return NextResponse.json(
        { error: 'Selecione ao menos 1 departamento em que deseja servir.' },
        { status: 400 }
      );
    }

    const admin = createAdminClient();

    // 1. Atualiza creative.perfis
    const { error: errPerfil } = await admin
      .from('perfis')
      .update({
        nome,
        perfil_completo: true,
      })
      .eq('user_id', uid);

    if (errPerfil) throw errPerfil;

    // 2. Busca ou cria registro em creative.voluntarios se houver departamentos selecionados
    //    ou se o usuário já possuir vínculo de voluntário
    const { data: volExistente } = await admin
      .from('voluntarios')
      .select('id, telefone, departamento_id')
      .eq('user_id', uid)
      .maybeSingle();

    const novaFoto =
      foto_url !== undefined
        ? foto_url
        : volExistente?.telefone?.startsWith('http')
          ? volExistente.telefone
          : null;

    let voluntarioId = volExistente?.id ?? null;

    if (voluntarioId) {
      const { error: errVolUpd } = await admin
        .from('voluntarios')
        .update({
          nome,
          telefone: novaFoto,
          departamento_id: rawDepts[0] ?? volExistente?.departamento_id ?? null,
          ativo: true,
        })
        .eq('id', voluntarioId);
      if (errVolUpd) throw errVolUpd;
    } else if (rawDepts.length > 0 || perfil.role === 'voluntario') {
      const { data: novoVol, error: errVolIns } = await admin
        .from('voluntarios')
        .insert({
          nome,
          telefone: novaFoto,
          cargo: ROLE_LABEL[perfil.role] || 'Voluntário',
          departamento_id: rawDepts[0] ?? null,
          ativo: true,
          user_id: uid,
        })
        .select('id')
        .single();
      if (errVolIns) throw errVolIns;
      voluntarioId = novoVol.id;
    }

    // 3. Sincroniza departamentos em creative.voluntario_departamentos
    if (voluntarioId) {
      await admin.from('voluntario_departamentos').delete().eq('voluntario_id', voluntarioId);

      if (rawDepts.length > 0) {
        const { error: errVd } = await admin.from('voluntario_departamentos').insert(
          rawDepts.map((departamento_id) => ({
            voluntario_id: voluntarioId!,
            departamento_id,
          }))
        );
        if (errVd) throw errVd;
      }
    }

    // 4. Sincroniza metadados no Supabase Auth
    await admin.auth.admin.updateUserById(uid, {
      user_metadata: {
        nome,
        full_name: nome,
        ...(novaFoto !== null ? { avatar_url: novaFoto } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      nome,
      foto_url: novaFoto,
      departamentos: rawDepts,
    });
  } catch (error) {
    console.error('Erro ao atualizar perfil:', error);
    const message =
      error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : 'Erro ao salvar alterações do perfil';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

