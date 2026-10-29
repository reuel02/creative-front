"use client";

import {
  LayoutDashboard,
  Users,
  ClipboardList,
  PlusCircle,
  Church,
  UserCircle,
  X,
  LogOut,
  CalendarCheck,
  CalendarDays,
  UsersRound,
  ShieldCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABEL, itensDeMenu, type Role } from "@/lib/permissoes";

/** Catálogo de itens; cada papel só vê as rotas que lhe são permitidas */
const CATALOGO: Record<string, { icon: typeof LayoutDashboard; nome: (role: Role) => string }> = {
  "/": { icon: LayoutDashboard, nome: (r) => (r === "voluntario" ? "Minhas Escalas" : "Visão Geral") },
  "/escala": { icon: PlusCircle, nome: () => "Nova Escala" },
  "/equipe": { icon: Users, nome: (r) => (r === "lider_departamento" ? "Minha Equipe" : "Equipe") },
  "/cultos": { icon: Church, nome: () => "Cultos" },
  "/relatorios": { icon: ClipboardList, nome: () => "Relatórios" },
  "/usuarios": { icon: ShieldCheck, nome: () => "Usuários" },
  "/disponibilidade": { icon: CalendarCheck, nome: () => "Disponibilidade" },
  "/minha-equipe": { icon: UsersRound, nome: () => "Minha Equipe" },
  "/cronograma": { icon: CalendarDays, nome: () => "Cronograma de Cultos" },
};

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  role: Role;
  nome: string;
}

export default function Sidebar({ isOpen, onClose, role, nome }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const menuItems = itensDeMenu(role)
    .filter((href) => CATALOGO[href])
    .map((href) => ({ href, icon: CATALOGO[href].icon, name: CATALOGO[href].nome(role) }));

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      {/* ── Overlay (mobile only) ── */}
      <div
        className={`
          fixed inset-0 bg-black/60 backdrop-blur-sm z-40 transition-opacity duration-300
          md:hidden
          ${isOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}
        `}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* ── Sidebar Panel ── */}
      <aside
        className={`
          fixed left-0 top-0 z-50 flex flex-col w-64 h-screen
          bg-creative-dark border-r border-creative-border/10
          transition-transform duration-300 ease-in-out
          overflow-hidden
          ${isOpen ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0
        `}
        aria-label="Menu de navegação"
      >
        {/* ── Header: Logo + Fechar (mobile) ── */}
        <div className="flex items-center justify-between px-6 pt-12 pb-4">
          <div className="relative w-full h-12">
            <Image
              src="/logo.svg"
              alt="Logo do Creative"
              fill
              className="object-contain object-left scale-[4] origin-left drop-shadow-lg brightness-110"
              priority
            />
          </div>
          {/* Botão fechar — apenas mobile */}
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg text-creative-sidebar-text hover:text-white hover:bg-white/10 transition-colors z-10"
            aria-label="Fechar menu"
          >
            <X size={20} />
          </button>
        </div>

                  {/* Usuário logado e papel */}
        <div className="px-6 -mt-2">
          <p className="text-sm font-semibold text-white truncate">{nome || "Usuário"}</p>
          <p className="text-[11px] text-creative-sidebar-text">{ROLE_LABEL[role]}</p>
        </div>

        {/* Linha separadora */}
        <div className="w-full h-px bg-creative-border/10 mt-4 mb-8" />

        {/* ── Menu de Links ── */}
        <nav className="flex flex-col gap-1 px-4 flex-1">
          {menuItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                href={item.href}
                key={item.name}
                onClick={onClose}
                className={`
                  relative flex flex-row gap-4 items-center px-4 py-3 rounded-xl
                  cursor-pointer transition-all duration-200
                  ${
                    isActive
                      ? "bg-white/10 text-white"
                      : "text-creative-sidebar-text hover:text-creative-light hover:bg-white/5"
                  }
                `}
              >
                {/* Indicador de rota ativa */}
                {isActive && (
                  <div className="absolute left-0 w-1 h-5 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
                )}
                <Icon size={20} />
                <span className="font-medium text-sm tracking-wide">
                  {item.name}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* ── Footer: Perfil + Logout ── */}
        <div className="px-4 pb-6 flex flex-col gap-1">
          <div className="w-full h-px bg-creative-border/10 mb-4" />

          <Link
            href="/perfil"
            onClick={onClose}
            className={`
              relative flex flex-row gap-4 items-center px-4 py-3 rounded-xl
              cursor-pointer transition-all duration-200
              ${
                pathname === "/perfil"
                  ? "bg-white/10 text-white"
                  : "text-creative-sidebar-text hover:text-creative-light hover:bg-white/5"
              }
            `}
          >
            {pathname === "/perfil" && (
              <div className="absolute left-0 w-1 h-5 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
            )}
            <UserCircle size={20} />
            <span className="font-medium text-sm tracking-wide">
              Meu Perfil
            </span>
          </Link>

          <button
            onClick={handleLogout}
            className="flex flex-row gap-4 items-center px-4 py-3 rounded-xl cursor-pointer transition-all duration-200 text-creative-sidebar-text hover:text-red-400 hover:bg-red-500/10 w-full text-left"
          >
            <LogOut size={20} />
            <span className="font-medium text-sm tracking-wide">Sair</span>
          </button>

          {/* ── Developer Credits ── */}
          <div className="mt-8 mb-2 flex flex-col items-center gap-1 opacity-40 hover:opacity-100 transition-opacity duration-500">
             <div className="flex items-center gap-1.5">
               <div className="w-1 h-1 rounded-full bg-green-500 animate-pulse" />
               <span className="text-[10px] font-bold text-white tracking-widest uppercase">Creative v1.0</span>
             </div>
             <p className="text-[10px] text-creative-sidebar-text font-medium">
               Desenvolvido com <span className="text-red-500">❤️</span> por 
               <span className="text-white ml-1">Reuel Ferreira</span>
             </p>
          </div>
        </div>
      </aside>
    </>
  );
}