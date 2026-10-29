/**
 * app/(dashboard)/layout.tsx
 *
 * SERVER COMPONENT — carrega o perfil (papel de acesso) do usuário e entrega
 * ao shell do dashboard. Voluntários sem perfil completo vão para o
 * primeiro acesso (/onboarding).
 */

import { redirect } from "next/navigation";
import DashboardShell from "@/components/dashboard-shell";
import { getContexto } from "@/lib/auth/perfil";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { uid, perfil } = await getContexto();

  // Sem sessão válida: o middleware já cuida do redirecionamento; este é só um reforço
  if (!uid) redirect("/login");

  if (!perfil) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-md bg-white border border-amber-200 rounded-2xl p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-gray-900 mb-2">Perfil não encontrado</h1>
          <p className="text-sm text-gray-600">
            Não encontramos o seu perfil de acesso. Se você é o desenvolvedor, aplique a
            migração em <code>supabase/migrations</code>; caso contrário, fale com um líder.
          </p>
        </div>
      </div>
    );
  }

  if (perfil.role === "voluntario" && !perfil.perfilCompleto) {
    redirect("/onboarding");
  }

  return <DashboardShell perfil={perfil}>{children}</DashboardShell>;
}
