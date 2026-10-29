/**
 * lib/permissoes.ts
 *
 * Papéis de acesso e rotas permitidas por papel. Sem dependências de servidor,
 * pode ser usado tanto em Server quanto em Client Components.
 *
 * A segurança real está no RLS do banco (supabase/migrations); estas regras
 * controlam o que cada papel enxerga e acessa na interface.
 */

export type Role = 'admin' | 'lider_creative' | 'lider_departamento' | 'voluntario';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Administrador Geral',
  lider_creative: 'Líder do Creative',
  lider_departamento: 'Líder de Departamento',
  voluntario: 'Voluntário',
};

export interface PerfilAtual {
  userId: string;
  nome: string;
  email: string;
  role: Role;
  perfilCompleto: boolean;
  /** Departamentos que o usuário lidera (líder de departamento) */
  departamentosLiderados: number[];
  /** Id na tabela voluntarios (quando o usuário também é voluntário) */
  voluntarioId: number | null;
}

/** Administrador geral e líder do Creative: acesso total */
export const isGestor = (role: Role) => role === 'admin' || role === 'lider_creative';

/** Qualquer tipo de líder (pode gerar escalas) */
export const isLider = (role: Role) => role !== 'voluntario';

const ROTAS_GESTOR = [
  '/', '/escala', '/equipe', '/cultos', '/relatorios', '/usuarios', '/perfil',
];

const ROTAS_POR_ROLE: Record<Role, string[]> = {
  admin: ROTAS_GESTOR,
  lider_creative: ROTAS_GESTOR,
  lider_departamento: ['/', '/escala', '/equipe', '/cultos', '/perfil'],
  voluntario: ['/', '/disponibilidade', '/minha-equipe', '/cronograma', '/perfil'],
};

export function rotaPermitida(role: Role, pathname: string): boolean {
  return ROTAS_POR_ROLE[role].some((rota) =>
    rota === '/' ? pathname === '/' : pathname === rota || pathname.startsWith(rota + '/')
  );
}

export function itensDeMenu(role: Role): string[] {
  return ROTAS_POR_ROLE[role].filter((r) => r !== '/perfil');
}

