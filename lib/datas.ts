/**
 * lib/datas.ts
 *
 * Helpers de data/hora. O banco guarda a hora local do culto como se fosse UTC
 * (ex.: '2026-11-01T18:00:00+00' = 18:00 de Brasília), então SEMPRE lemos a
 * string literal, sem converter pelo fuso do navegador.
 */

const SEM_OFFSET = /([+-]\d{2}:?\d{2}|Z)$/;

/** 'YYYY-MM-DD' da string ISO */
export function extrairData(iso: string): string {
  return iso.includes('T') ? iso.split('T')[0] : iso.split(' ')[0];
}

/** 'HH:MM' da string ISO */
export function extrairHora(iso: string): string {
  const semOffset = iso.replace(SEM_OFFSET, '');
  const parte = semOffset.includes('T') ? semOffset.split('T')[1] : semOffset.split(' ')[1];
  return (parte ?? '').substring(0, 5);
}

/** Chave ordenável 'YYYY-MM-DDTHH:MM' */
export function chaveOrdenavel(iso: string): string {
  return `${extrairData(iso)}T${extrairHora(iso)}`;
}

/** 'dd/mm/aaaa' */
export function formatarData(iso: string): string {
  const [ano, mes, dia] = extrairData(iso).split('-');
  return `${dia}/${mes}/${ano}`;
}

/** 'dd/mm' */
export function formatarDiaMes(iso: string): string {
  const [, mes, dia] = extrairData(iso).split('-');
  return `${dia}/${mes}`;
}

/** 'dd/mm/aaaa às HH:MM' */
export function formatarDataHora(iso: string): string {
  return `${formatarData(iso)} às ${extrairHora(iso)}`;
}

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** 0 = domingo … 6 = sábado, a partir da data literal */
export function diaDaSemana(iso: string): number {
  const [a, m, d] = extrairData(iso).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

export function nomeDiaSemana(iso: string): string {
  return DIAS[diaDaSemana(iso)];
}

/** Sábado ou domingo */
export function ehFimDeSemana(iso: string): boolean {
  const dia = diaDaSemana(iso);
  return dia === 0 || dia === 6;
}

/** Agora no fuso de Brasília como chave 'YYYY-MM-DDTHH:MM' (comparável com chaveOrdenavel) */
export function agoraBrasilia(): string {
  const s = new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  return s.replace(' ', 'T').substring(0, 16);
}

/** 'YYYY-MM-DD' de hoje em Brasília */
export function hojeBrasilia(): string {
  return agoraBrasilia().split('T')[0];
}

