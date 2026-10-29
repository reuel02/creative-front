/**
 * app/onboarding/page.tsx
 *
 * SERVER COMPONENT — primeiro acesso do voluntário: define nome e 1 ou 2
 * departamentos em que quer servir.
 */

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getContexto } from '@/lib/auth/perfil';
import OnboardingForm from '@/components/voluntario/onboarding-form';
import type { Departamento } from '@/lib/types/database';

export default async function OnboardingPage() {
  const { uid, perfil } = await getContexto();

  if (!uid) redirect('/login');
  if (!perfil || perfil.perfilCompleto || perfil.role !== 'voluntario') redirect('/');

  const supabase = await createClient();
  const { data } = await supabase.from('departamentos').select('id, nome').order('nome');

  return (
    <OnboardingForm
      nomeInicial={perfil.nome}
      departamentos={(data ?? []) as Pick<Departamento, 'id' | 'nome'>[]}
    />
  );
}

