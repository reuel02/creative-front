/**
 * app/api/cron/lembretes/route.ts
 *
 * GET /api/cron/lembretes
 *
 * Envia, um dia antes, e-mail de lembrete aos voluntários escalados.
 * Roda 1x por dia via cron (vercel.json). Protegido por CRON_SECRET:
 * o Vercel envia "Authorization: Bearer <CRON_SECRET>" automaticamente.
 *
 * Idempotente: marca escala_voluntarios.lembrete_enviado para não repetir.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { appUrl, enviarEmail, escapeHtml, layoutEmail } from '@/lib/email';
import { extrairHora, formatarData, nomeDiaSemana } from '@/lib/datas';

export const dynamic = 'force-dynamic';

/** 'YYYY-MM-DD' de hoje + dias, no fuso de Brasília */
function dataBrasiliaMais(dias: number): string {
  const agora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }); // 'YYYY-MM-DD HH:MM:SS'
  const [ano, mes, dia] = agora.split(' ')[0].split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia + dias));
  return d.toISOString().split('T')[0];
}

export async function GET(request: NextRequest) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || request.headers.get('authorization') !== `Bearer ${segredo}`) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const amanha = dataBrasiliaMais(1);
    const depoisDeAmanha = dataBrasiliaMais(2);

    // Horários dos cultos são gravados como "hora local escrita em UTC"
    const { data: escalas } = await admin
      .from('escalas')
      .select('id, data_hora, culto_id, departamento_id')
      .gte('data_hora', `${amanha}T00:00:00+00:00`)
      .lt('data_hora', `${depoisDeAmanha}T00:00:00+00:00`);

    if (!escalas?.length) {
      return NextResponse.json({ data: amanha, enviados: 0, mensagem: 'Nenhuma escala para amanhã' });
    }

    const escalaIds = escalas.map((e: { id: number }) => e.id);
    const cultoIds = [...new Set(escalas.map((e: { culto_id: number | null }) => e.culto_id).filter(Boolean))];
    const deptIds = [...new Set(escalas.map((e: { departamento_id: number }) => e.departamento_id))];

    const [vinculosRes, cultosRes, deptsRes] = await Promise.all([
      admin
        .from('escala_voluntarios')
        .select('id, escala_id, voluntario_id')
        .in('escala_id', escalaIds)
        .eq('lembrete_enviado', false),
      admin.from('cultos').select('id, nome').in('id', cultoIds),
      admin.from('departamentos').select('id, nome').in('id', deptIds),
    ]);

    const vinculos = (vinculosRes.data ?? []) as { id: number; escala_id: number; voluntario_id: number }[];
    if (!vinculos.length) {
      return NextResponse.json({ data: amanha, enviados: 0, mensagem: 'Lembretes já enviados' });
    }

    const { data: voluntarios } = await admin
      .from('voluntarios')
      .select('id, nome, user_id')
      .in('id', [...new Set(vinculos.map((v) => v.voluntario_id))]);

    const userIds = (voluntarios ?? [])
      .map((v: { user_id: string | null }) => v.user_id)
      .filter((id: string | null): id is string => !!id);

    const { data: perfis } = userIds.length
      ? await admin.from('perfis').select('user_id, email').in('user_id', userIds)
      : { data: [] };

    const emailPorUser = new Map<string, string>(
      (perfis ?? []).map((p: { user_id: string; email: string | null }) => [p.user_id, p.email ?? ''])
    );
    const volPorId = new Map<number, { nome: string; user_id: string | null }>(
      (voluntarios ?? []).map((v: { id: number; nome: string; user_id: string | null }) => [v.id, v])
    );
    const cultoPorId = new Map<number, string>(
      (cultosRes.data ?? []).map((c: { id: number; nome: string }) => [c.id, c.nome])
    );
    const deptPorId = new Map<number, string>(
      (deptsRes.data ?? []).map((d: { id: number; nome: string }) => [d.id, d.nome])
    );
    const escalaPorId = new Map<number, { data_hora: string; culto_id: number | null; departamento_id: number }>(
      escalas.map((e: { id: number; data_hora: string; culto_id: number | null; departamento_id: number }) => [e.id, e])
    );

    const enviadosIds: number[] = [];
    let semEmail = 0;

    await Promise.all(
      vinculos.map(async (v) => {
        const vol = volPorId.get(v.voluntario_id);
        const email = vol?.user_id ? emailPorUser.get(vol.user_id) : undefined;
        const escala = escalaPorId.get(v.escala_id);
        if (!vol || !email || !escala) {
          semEmail++;
          return;
        }

        const cultoNome = (escala.culto_id && cultoPorId.get(escala.culto_id)) || 'Culto';
        const deptNome = deptPorId.get(escala.departamento_id) ?? 'seu departamento';
        const quando = `${nomeDiaSemana(escala.data_hora)}, ${formatarData(escala.data_hora)} às ${extrairHora(escala.data_hora)}`;

        const resultado = await enviarEmail({
          para: email,
          assunto: `Lembrete: você está escalado amanhã — ${cultoNome}`,
          html: layoutEmail(
            'Você está escalado amanhã',
            `<p>Olá, ${escapeHtml(vol.nome.split(' ')[0])}!</p>
             <p>Lembrete: você está escalado no departamento <strong>${escapeHtml(deptNome)}</strong>
             no culto <strong>${escapeHtml(cultoNome)}</strong>, <strong>${escapeHtml(quando)}</strong>.</p>
             <p style="color:#64748b">Se não puder comparecer, acesse o sistema (cancelamentos só são permitidos com 3 dias de antecedência).</p>`,
            { texto: 'Ver minhas escalas', url: appUrl() }
          ),
        });

        if (resultado.ok) enviadosIds.push(v.id);
      })
    );

    if (enviadosIds.length) {
      await admin.from('escala_voluntarios').update({ lembrete_enviado: true }).in('id', enviadosIds);
    }

    return NextResponse.json({
      data: amanha,
      candidatos: vinculos.length,
      enviados: enviadosIds.length,
      semEmail,
    });
  } catch (error) {
    console.error('Erro no cron de lembretes:', error);
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 });
  }
}

