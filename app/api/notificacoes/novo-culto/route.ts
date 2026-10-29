/**
 * app/api/notificacoes/novo-culto/route.ts
 *
 * POST /api/notificacoes/novo-culto  { cultoId }
 *
 * Avisa por e-mail os líderes (líderes do Creative e líderes de departamento)
 * que um novo culto foi cadastrado e que é preciso criar a escala.
 * Só administrador geral e líder do Creative podem disparar.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getContexto } from '@/lib/auth/perfil';
import { isGestor } from '@/lib/permissoes';
import { createAdminClient } from '@/lib/supabase/admin';
import { appUrl, enviarEmail, escapeHtml, layoutEmail } from '@/lib/email';
import { extrairHora, formatarData, nomeDiaSemana } from '@/lib/datas';

export async function POST(request: NextRequest) {
  const { perfil } = await getContexto();
  if (!perfil || !isGestor(perfil.role)) {
    return NextResponse.json({ error: 'Sem permissão' }, { status: 403 });
  }

  const { cultoId } = await request.json().catch(() => ({}));
  if (!cultoId) {
    return NextResponse.json({ error: 'cultoId é obrigatório' }, { status: 400 });
  }

  try {
    const admin = createAdminClient();

    const [{ data: culto }, { data: lideres }] = await Promise.all([
      admin.from('cultos').select('id, nome, data').eq('id', cultoId).maybeSingle(),
      admin
        .from('perfis')
        .select('nome, email')
        .in('role', ['lider_creative', 'lider_departamento'])
        .not('email', 'is', null),
    ]);

    if (!culto) {
      return NextResponse.json({ error: 'Culto não encontrado' }, { status: 404 });
    }

    const quando = `${nomeDiaSemana(culto.data)}, ${formatarData(culto.data)} às ${extrairHora(culto.data)}`;

    const resultados = await Promise.all(
      (lideres ?? []).map((l: { nome: string; email: string }) =>
        enviarEmail({
          para: l.email,
          assunto: `Novo culto cadastrado: ${culto.nome} — crie a escala`,
          html: layoutEmail(
            'Novo culto cadastrado',
            `<p>Olá${l.nome ? `, ${escapeHtml(l.nome.split(' ')[0])}` : ''}!</p>
             <p>Foi cadastrado o culto <strong>${escapeHtml(culto.nome)}</strong> para
             <strong>${escapeHtml(quando)}</strong>.</p>
             <p>Acesse o sistema e crie a escala do seu departamento.</p>`,
            { texto: 'Criar escala', url: `${appUrl()}/escala` }
          ),
        })
      )
    );

    return NextResponse.json({
      destinatarios: resultados.length,
      enviados: resultados.filter((r) => r.ok).length,
    });
  } catch (error) {
    console.error('Erro ao notificar líderes sobre novo culto:', error);
    return NextResponse.json({ error: 'Erro interno ao enviar e-mails' }, { status: 500 });
  }
}

