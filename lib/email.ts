/**
 * lib/email.ts
 *
 * Envio de e-mails transacionais via Resend (https://resend.com), usando a API
 * REST — sem dependências extras. Apenas server-side.
 *
 * Variáveis de ambiente:
 *   RESEND_API_KEY  chave da API do Resend
 *   EMAIL_FROM      remetente, ex.: "Creative <escalas@seudominio.com>"
 *   APP_URL         URL pública do sistema (links nos e-mails)
 */

export function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function appUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}

interface Mensagem {
  para: string;
  assunto: string;
  html: string;
}

export interface ResultadoEnvio {
  ok: boolean;
  erro?: string;
}

export async function enviarEmail({ para, assunto, html }: Mensagem): Promise<ResultadoEnvio> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;

  if (!apiKey || !from) {
    console.warn('E-mail não enviado: defina RESEND_API_KEY e EMAIL_FROM no ambiente.');
    return { ok: false, erro: 'Serviço de e-mail não configurado' };
  }

  try {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [para], subject: assunto, html }),
    });

    if (!resposta.ok) {
      const detalhe = await resposta.text();
      console.error('Falha ao enviar e-mail:', resposta.status, detalhe);
      return { ok: false, erro: `Resend ${resposta.status}` };
    }
    return { ok: true };
  } catch (error) {
    console.error('Erro de rede ao enviar e-mail:', error);
    return { ok: false, erro: 'Erro de rede' };
  }
}

/** Layout simples e consistente para todos os e-mails */
export function layoutEmail(titulo: string, corpoHtml: string, botao?: { texto: string; url: string }): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;background:#f1f5f9;padding:24px">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e2e8f0">
      <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">${escapeHtml(titulo)}</h1>
      <div style="font-size:14px;line-height:1.6;color:#334155">${corpoHtml}</div>
      ${
        botao
          ? `<p style="margin:28px 0 0"><a href="${botao.url}" style="background:#0f172a;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 20px;border-radius:10px;display:inline-block">${escapeHtml(botao.texto)}</a></p>`
          : ''
      }
      <p style="margin:28px 0 0;font-size:11px;color:#94a3b8">Sistema Creative — mensagem automática.</p>
    </div>
  </div>`;
}

