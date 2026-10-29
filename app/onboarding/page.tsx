/**
 * app/onboarding/page.tsx
 *
 * SERVER COMPONENT — primeiro acesso do voluntário (inclusive usuários já
 * existentes no Supabase Auth que fazem login pela primeira vez): define nome,
 * foto de perfil e 1 ou 2 departamentos em que quer servir.
 */

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getContexto } from '@/lib/auth/perfil';
import OnboardingForm from '@/components/voluntario/onboarding-form';
import type { Departamento } from '@/lib/types/database';

export default async function OnboardingPage() {
  const { uid, perfil } = await getContexto();

  if (!uid) redirect('/login');
  if (!perfil || perfil.perfilCompleto) redirect('/');

  const supabase = await createClient();
  const { data } = await supabase.from('departamentos').select('id, nome').order('nome');

  return (
    <OnboardingForm
      nomeInicial={perfil.nome}
      email={perfil.email}
      departamentos={(data ?? []) as Pick<Departamento, 'id' | 'nome'>[]}
    />
  );
}
