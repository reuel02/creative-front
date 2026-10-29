/**
 * app/api/voluntarios/[id]/route.ts
 *
 * DELETE /api/voluntarios/:id
 *
 * Exclui um voluntário do sistema (e a conta de login dele, se existir).
 * SOMENTE o administrador geral pode executar.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getContexto } from '@/lib/auth/perfil';
import { createAdminClient } from '@/lib/supabase/admin';

export async function DELETE(_request: NextRequest, ctx: RouteContext<'/api/voluntarios/[id]'>) {
  const { perfil } = await getContexto();
  if (perfil?.role !== 'admin') {
    return NextResponse.json(
      { error: 'Somente o administrador geral pode excluir voluntários' },
      { status: 403 }
    );
  }

  const { id } = await ctx.params;
  const voluntarioId = Number(id);
  if (!Number.isInteger(voluntarioId)) {
    return NextResponse.json({ error: 'Id inválido' }, { status: 400 });
  }

  try {
    const admin = createAdminClient();

    const { data: voluntario } = await admin
      .from('voluntarios')
      .select('id, user_id')
      .eq('id', voluntarioId)
      .maybeSingle();

    if (!voluntario) {
      return NextResponse.json({ error: 'Voluntário não encontrado' }, { status: 404 });
    }

    // Remove vínculos antes (FKs) para garantir que não haja erro de restrição
    const [resEscala, resDisp, resDept] = await Promise.all([
      admin.from('escala_voluntarios').delete().eq('voluntario_id', voluntarioId),
      admin.from('disponibilidades').delete().eq('voluntario_id', voluntarioId),
      admin.from('voluntario_departamentos').delete().eq('voluntario_id', voluntarioId),
    ]);

    if (resEscala.error) throw resEscala.error;
    if (resDisp.error) throw resDisp.error;
    if (resDept.error) throw resDept.error;

    const { error: errDel } = await admin.from('voluntarios').delete().eq('id', voluntarioId);
    if (errDel) throw errDel;

    // Remove também a conta de login (e o perfil, em cascata)
    if (voluntario.user_id && voluntario.user_id !== perfil.userId) {
      const { error: errAuth } = await admin.auth.admin.deleteUser(voluntario.user_id);
      if (errAuth) console.error('Voluntário removido, mas falhou ao excluir o login:', errAuth);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Erro ao excluir voluntário:', error);
    const message =
      error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : 'Erro ao excluir voluntário';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

