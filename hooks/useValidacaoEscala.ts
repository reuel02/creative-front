import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import type { Culto, Voluntario } from '@/lib/types/database';
import {
  LIMITE_EQUIPE_REDUZIDA,
  chaveDisponibilidade,
  indexarHistorico,
  ordenarCultos,
  type ContextoRegras,
  type RegistroEscala,
} from '@/lib/escalas/regras';

interface DadosDepartamento {
  voluntarios: Voluntario[];
  historico: RegistroEscala[];
  indisponiveis: Set<string>;
  /** culto_id → escala_id das escalas que o departamento já possui */
  escalasExistentes: Map<number, number>;
}

const VAZIO: DadosDepartamento = {
  voluntarios: [],
  historico: [],
  indisponiveis: new Set(),
  escalasExistentes: new Map(),
};

/**
 * Carrega tudo o que a tela de escala precisa para validar as regras de um
 * departamento: voluntários, escalas já existentes do departamento, histórico
 * de escalas dos voluntários e indisponibilidades — consultas independentes
 * rodam em paralelo.
 *
 * As regras em si (bloqueios, última escala, escala rápida) estão em
 * lib/escalas/regras.ts.
 *
 * @param departamentoId departamento selecionado ('' = nenhum)
 * @param cultos todos os cultos cadastrados
 * @param ignorarEscalaId escala em edição (suas linhas não contam como conflito)
 */
export function useValidacaoEscala(
  departamentoId: number | '',
  cultos: Culto[],
  ignorarEscalaId: number | null
) {
  const [loading, setLoading] = useState(false);
  const [dados, setDados] = useState<DadosDepartamento>(VAZIO);

  useEffect(() => {
    if (departamentoId === '') return;
    let cancelado = false;

    async function carregar(deptId: number) {
      setLoading(true);
      try {
        const supabase = createClient();

        // Etapa 1 (paralela): membros do departamento e escalas já existentes dele
        const [vincRes, escalasRes] = await Promise.all([
          supabase
            .from('voluntario_departamentos')
            .select('voluntarios!inner(*)')
            .eq('departamento_id', deptId)
            .eq('voluntarios.ativo', true),
          supabase.from('escalas').select('id, culto_id').eq('departamento_id', deptId),
        ]);

        const vols = ((vincRes.data ?? []) as unknown as { voluntarios: Voluntario }[])
          .map((r) => r.voluntarios)
          .sort((a, b) => a.nome.localeCompare(b.nome));
        const ids = vols.map((v) => v.id);

        // Etapa 2 (paralela): histórico (todos os departamentos) e disponibilidade
        const [histRes, dispRes] = ids.length
          ? await Promise.all([
              supabase.rpc('fn_historico_voluntarios', { p_voluntarios: ids }),
              supabase
                .from('disponibilidades')
                .select('voluntario_id, culto_id')
                .eq('disponivel', false)
                .in('voluntario_id', ids),
            ])
          : [{ data: [] }, { data: [] }];

        const existentes = new Map<number, number>();
        for (const e of (escalasRes.data ?? []) as { id: number; culto_id: number | null }[]) {
          if (e.culto_id != null && e.id !== ignorarEscalaId) existentes.set(e.culto_id, e.id);
        }

        if (cancelado) return;
        setDados({
          voluntarios: vols,
          historico: ((histRes.data ?? []) as RegistroEscala[]).filter(
            (h) => h.escala_id !== ignorarEscalaId
          ),
          indisponiveis: new Set(
            ((dispRes.data ?? []) as { voluntario_id: number; culto_id: number }[]).map((d) =>
              chaveDisponibilidade(d.voluntario_id, d.culto_id)
            )
          ),
          escalasExistentes: existentes,
        });
      } catch (err) {
        console.error('Erro ao carregar dados de validação da escala:', err);
      } finally {
        if (!cancelado) setLoading(false);
      }
    }

    carregar(departamentoId);
    return () => {
      cancelado = true;
    };
  }, [departamentoId, ignorarEscalaId]);

  // Sem departamento selecionado, nada é exibido (mesmo que haja dados antigos em memória)
  const atual = departamentoId === '' ? VAZIO : dados;

  const cultosOrdenados = useMemo(() => ordenarCultos(cultos), [cultos]);
  const equipeReduzida = atual.voluntarios.length < LIMITE_EQUIPE_REDUZIDA;

  const ctx: ContextoRegras = useMemo(
    () => ({
      cultosOrdenados,
      porVoluntario: indexarHistorico(atual.historico),
      indisponiveis: atual.indisponiveis,
      equipeReduzida,
    }),
    [cultosOrdenados, atual.historico, atual.indisponiveis, equipeReduzida]
  );

  return {
    loading,
    voluntarios: atual.voluntarios,
    escalasExistentes: atual.escalasExistentes,
    ctx,
    equipeReduzida,
  };
}
