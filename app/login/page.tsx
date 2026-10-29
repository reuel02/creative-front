'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Camera,
  Monitor,
  Clapperboard,
  Lightbulb,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  CalendarCheck,
  Users,
  Sparkles,
} from 'lucide-react';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErro(null);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      const mensagens: Record<string, string> = {
        'Invalid login credentials': 'E-mail ou senha inválidos.',
        invalid_credentials: 'E-mail ou senha inválidos.',
        'Email not confirmed': 'Confirme seu e-mail antes de fazer login.',
        'Too many requests': 'Muitas tentativas. Aguarde alguns minutos.',
      };

      const mensagem =
        Object.entries(mensagens).find(([key]) => error.message.includes(key))?.[1] ??
        error.message;

      setErro(mensagem);
      setLoading(false);
      return;
    }

    const from = searchParams.get('from') || '/';
    router.push(from);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <label
          htmlFor="email"
          className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
        >
          E-mail de acesso
        </label>
        <input
          id="email"
          type="email"
          placeholder="seuemail@exemplo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
          required
          autoComplete="email"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="password"
          className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
        >
          Senha
        </label>
        <div className="relative">
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-3.5 pr-12 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
            required
            autoComplete="current-password"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
          >
            {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
      </div>

      {erro && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
          <span className="mt-0.5 shrink-0">⚠️</span>
          <span>{erro}</span>
        </div>
      )}

      <button
        id="login-submit"
        type="submit"
        disabled={loading}
        className="w-full bg-slate-900 text-white text-sm font-bold py-4 rounded-xl shadow-lg shadow-slate-900/15 hover:bg-slate-800 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {loading ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            Entrando no Creative Hub...
          </>
        ) : (
          <>
            Entrar no Creative Hub
            <ArrowRight size={18} />
          </>
        )}
      </button>
    </form>
  );
}

export default function Login() {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 font-sans">
      {/* ── CABEÇALHO MOBILE: Identidade Visual Compacta ── */}
      <div className="flex lg:hidden flex-col bg-creative-dark text-white px-6 pt-8 pb-7 relative overflow-hidden">
        <div className="absolute -top-16 -right-16 w-48 h-48 bg-blue-500/20 blur-3xl rounded-full pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between">
          <div className="relative w-36 h-10 overflow-hidden">
            <Image
              src="/logo.svg"
              alt="Creative Hub"
              fill
              className="object-contain object-left scale-[3.4] origin-left brightness-125"
              priority
            />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest bg-white/10 border border-white/15 px-3 py-1 rounded-full text-blue-300">
            Creative Hub
          </span>
        </div>
        <p className="relative z-10 text-xs text-white/70 mt-3 leading-relaxed">
          Plataforma de escalas, disponibilidade e equipes de voluntários e liderança.
        </p>
      </div>

      {/* ── PAINEL ESQUERDO (DESKTOP): Branding & Propósito do Sistema ── */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-creative-dark relative overflow-hidden flex-col justify-between p-12 xl:p-16 text-white">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-[-10%] right-[-10%] w-[70%] h-[70%] bg-blue-500/20 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-10%] left-[-10%] w-[70%] h-[70%] bg-indigo-500/10 blur-[120px] rounded-full" />
        </div>

        <div className="relative z-10">
          {/* Logo + Badge */}
          <div className="flex items-center justify-between mb-12">
            <div className="relative w-44 h-12 overflow-hidden">
              <Image
                src="/logo.svg"
                alt="Creative Hub"
                fill
                className="object-contain object-left scale-[3.6] origin-left brightness-125"
                priority
              />
            </div>
            <span className="text-xs font-bold uppercase tracking-widest bg-white/10 border border-white/15 px-3.5 py-1.5 rounded-full text-blue-300">
              Creative Hub
            </span>
          </div>

          <h1 className="text-4xl xl:text-5xl font-black leading-tight tracking-tight mb-5">
            Sua escala e equipe <br />
            <span className="text-blue-400">em um só lugar.</span>
          </h1>
          <p className="text-white/70 text-base leading-relaxed max-w-md">
            O Creative Hub conecta voluntários e líderes para organizar os cultos,
            departamentos e disponibilidades de forma simples e transparente.
          </p>

          {/* Destaques do que cada perfil faz */}
          <div className="mt-10 space-y-4 max-w-md">
            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-2xl p-4">
              <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-300 shrink-0">
                <CalendarCheck size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Para Voluntários</h3>
                <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                  Consulte os dias em que está escalado, informe sua disponibilidade nos cultos e veja sua equipe.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-2xl p-4">
              <div className="p-2.5 rounded-xl bg-indigo-500/20 text-indigo-300 shrink-0">
                <Users size={20} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Para Líderes</h3>
                <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                  Gere escalas inteligentes em segundos respeitando a disponibilidade e o descanso dos voluntários.
                </p>
              </div>
            </div>
          </div>

          <div className="flex gap-3 mt-8">
            {[Camera, Monitor, Clapperboard, Lightbulb].map((Icon, i) => (
              <div
                key={i}
                className="p-3 bg-white/5 border border-white/10 rounded-xl text-white/50"
              >
                <Icon size={18} />
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 pt-8">
          <p className="text-white/35 text-xs tracking-widest uppercase font-medium">
            © 2026 Creative Hub · Gestão de Equipes e Escalas
          </p>
        </div>
      </div>

      {/* ── PAINEL DIREITO: Formulário de Login ── */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10 xl:p-16">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Acesse sua conta
            </h2>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base">
              Entre com seu e-mail e senha de voluntário ou liderança
            </p>
          </div>

          {/* Aviso de Primeiro Acesso para contas já criadas */}
          <div className="flex items-start gap-3 bg-blue-50/80 border border-blue-100 rounded-2xl p-4 text-xs text-blue-900">
            <Sparkles size={16} className="text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Primeiro acesso?</strong> Se sua conta já foi cadastrada, basta fazer login abaixo para configurar seu perfil e escolher seus departamentos.
            </p>
          </div>

          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50">
            <Suspense fallback={<div className="h-56 animate-pulse bg-slate-100 rounded-2xl" />}>
              <LoginForm />
            </Suspense>
          </div>

          <p className="text-center text-sm text-slate-500 font-medium">
            Ainda não tem uma conta?{' '}
            <Link
              href="/register"
              className="text-slate-900 hover:underline font-bold"
            >
              Criar conta de voluntário
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
