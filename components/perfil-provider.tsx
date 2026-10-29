'use client';

import { createContext, useContext } from 'react';
import type { PerfilAtual } from '@/lib/permissoes';

const PerfilContext = createContext<PerfilAtual | null>(null);

export function PerfilProvider({
  perfil,
  children,
}: {
  perfil: PerfilAtual;
  children: React.ReactNode;
}) {
  return <PerfilContext.Provider value={perfil}>{children}</PerfilContext.Provider>;
}

/** Perfil (papel de acesso) do usuário logado — válido dentro do dashboard */
export function usePerfil(): PerfilAtual {
  const perfil = useContext(PerfilContext);
  if (!perfil) throw new Error('usePerfil deve ser usado dentro de <PerfilProvider>');
  return perfil;
}

