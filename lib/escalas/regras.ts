/**
 * lib/escalas/regras.ts
 *
 * Regras de negócio das escalas (funções puras, sem acesso a banco):
 *  - Voluntário indisponível para o culto não pode ser escalado.
 *  - Não pode estar em dois departamentos no mesmo culto.
 *  - Escalado em culto consecutivo: só é permitido se AMBOS os cultos forem
 *    em dia de semana (seg–sex). Se algum for sábado/domingo, é bloqueado.
 *    (Equipes com menos de 3 voluntários ignoram esta regra.)
 *  - "Última vez escalado" para apoiar a escolha do líder.
 *  - Geração automática ("escala rápida"): prioriza quem está mais folgado.
 */

import type { Culto } from '@/lib/types/database';
import { chaveOrdenavel, ehFimDeSemana, formatarDiaMes } from '@/lib/datas';

export interface RegistroEscala {
  voluntario_id: number;
  escala_id: number;
  culto_id: number | null;
  data_hora: string;
  departamento_id: number;
}

/** Seleção em edição: id do culto → ids dos voluntários marcados */
export type Rascunho = Record<number, number[]>;

export interface ContextoRegras {
  /** TODOS os cultos, em ordem cronológica */
  cultosOrdenados: Culto[];
  /** Histórico de escalas dos voluntários, agrupado por voluntário */
  porVoluntario: Map<number, RegistroEscala[]>;
  /** Pares 'voluntario:culto' marcados como indisponíveis */
  indisponiveis: Set<string>;
  /** Equipe com menos de 3 voluntários: regra de culto consecutivo não se aplica */
  equipeReduzida: boolean;
}

export interface Bloqueio {
  regra: 'indisponivel' | 'mesmo_culto' | 'consecutivo';
  mensagem: string;
}

export const LIMITE_EQUIPE_REDUZIDA = 3;

export const chaveDisponibilidade = (voluntarioId: number, cultoId: number) =>
  `${voluntarioId}:${cultoId}`;

export function ordenarCultos(cultos: Culto[]): Culto[] {
  return [...cultos].sort((a, b) => chaveOrdenavel(a.data).localeCompare(chaveOrdenavel(b.data)));
}

export function indexarHistorico(historico: RegistroEscala[]): Map<number, RegistroEscala[]> {
  const mapa = new Map<number, RegistroEscala[]>();
  for (const h of historico) {
    const lista = mapa.get(h.voluntario_id);
    if (lista) lista.push(h);
    else mapa.set(h.voluntario_id, [h]);
  }
  return mapa;
}

function escaladoNoCulto(
  voluntarioId: number,
  cultoId: number,
  ctx: ContextoRegras,
  rascunho: Rascunho
): boolean {
  return (
    (ctx.porVoluntario.get(voluntarioId) ?? []).some((h) => h.culto_id === cultoId) ||
    (rascunho[cultoId] ?? []).includes(voluntarioId)
  );
}

/** Retorna o motivo do bloqueio ou null se o voluntário pode ser escalado no culto */
export function calcularBloqueio(
  voluntarioId: number,
  culto: Culto,
  ctx: ContextoRegras,
  rascunho: Rascunho
): Bloqueio | null {
  if (ctx.indisponiveis.has(chaveDisponibilidade(voluntarioId, culto.id))) {
    return { regra: 'indisponivel', mensagem: 'Indisponível para este culto' };
  }

  // Já escalado neste mesmo culto em outro departamento (o histórico já exclui a escala em edição)
  if ((ctx.porVoluntario.get(voluntarioId) ?? []).some((h) => h.culto_id === culto.id)) {
    return { regra: 'mesmo_culto', mensagem: 'Já escalado neste culto (outro departamento)' };
  }

  if (!ctx.equipeReduzida) {
    const idx = ctx.cultosOrdenados.findIndex((c) => c.id === culto.id);
    const vizinhos = [ctx.cultosOrdenados[idx - 1], ctx.cultosOrdenados[idx + 1]].filter(
      (c): c is Culto => !!c && idx >= 0
    );

    for (const vizinho of vizinhos) {
      if (!escaladoNoCulto(voluntarioId, vizinho.id, ctx, rascunho)) continue;
      if (ehFimDeSemana(culto.data) || ehFimDeSemana(vizinho.data)) {
        return {
          regra: 'consecutivo',
          mensagem: `Escalado no culto de ${formatarDiaMes(vizinho.data)} — em fim de semana não pode seguir`,
        };
      }
    }
  }

  return null;
}

/** Chave 'YYYY-MM-DDTHH:MM' da última escala ANTES do culto (null = nunca escalado antes) */
export function ultimaEscala(
  voluntarioId: number,
  culto: Culto,
  ctx: ContextoRegras,
  rascunho: Rascunho
): string | null {
  const limite = chaveOrdenavel(culto.data);
  let ultima: string | null = null;

  for (const h of ctx.porVoluntario.get(voluntarioId) ?? []) {
    const chave = chaveOrdenavel(h.data_hora);
    if (chave < limite && (ultima === null || chave > ultima)) ultima = chave;
  }

  for (const c of ctx.cultosOrdenados) {
    if (c.id === culto.id || !(rascunho[c.id] ?? []).includes(voluntarioId)) continue;
    const chave = chaveOrdenavel(c.data);
    if (chave < limite && (ultima === null || chave > ultima)) ultima = chave;
  }

  return ultima;
}

interface ParamsEscalaRapida {
  /** Cultos para os quais gerar a escala */
  cultos: Culto[];
  voluntarios: { id: number; nome: string }[];
  ctx: ContextoRegras;
  vagas: number;
}

/**
 * Escala rápida: para cada culto (em ordem cronológica) escolhe, entre os
 * voluntários disponíveis e sem bloqueio, os mais folgados — quem está há mais
 * tempo sem ser escalado (nunca escalados primeiro); empate: menos escalas no
 * total; depois ordem alfabética.
 */
export function gerarEscalaRapida({ cultos, voluntarios, ctx, vagas }: ParamsEscalaRapida): Rascunho {
  const rascunho: Rascunho = {};

  for (const culto of ordenarCultos(cultos)) {
    const total = (id: number) =>
      (ctx.porVoluntario.get(id)?.length ?? 0) +
      Object.values(rascunho).filter((ids) => ids.includes(id)).length;

    const candidatos = voluntarios
      .filter((v) => !calcularBloqueio(v.id, culto, ctx, rascunho))
      .map((v) => ({
        ...v,
        ultima: ultimaEscala(v.id, culto, ctx, rascunho) ?? '', // '' = nunca → vem primeiro
        total: total(v.id),
      }))
      .sort(
        (a, b) =>
          a.ultima.localeCompare(b.ultima) || a.total - b.total || a.nome.localeCompare(b.nome)
      );

    rascunho[culto.id] = candidatos.slice(0, vagas).map((v) => v.id);
  }

  return rascunho;
}

