'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Camera,
  Monitor,
  Clapperboard,
  Lightbulb,
  Eye,
  EyeOff,
  UserPlus,
  Loader2,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import Image from 'next/image';
import { createClient } from '@/lib/supabase/client';

export default function Register() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (password !== confirm) {
      setErro('As senhas não coincidem.');
      return;
    }

    if (password.length < 6) {
      setErro('A senha deve ter ao menos 6 caracteres.');
      return;
    }

    setLoading(true);

    const supabase = createClient();

    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { nome: nome.trim() },
      },
    });

    if (error) {
      const mensagens: Record<string, string> = {
        'User already registered': 'Este e-mail já possui conta cadastrada. Faça login diretamente!',
        'already been registered': 'Este e-mail já possui conta cadastrada. Faça login diretamente!',
        'Password should be at least': 'A senha deve ter ao menos 6 caracteres.',
        'Unable to validate email': 'E-mail inválido.',
      };

      const mensagem =
        Object.entries(mensagens).find(([key]) => error.message.includes(key))?.[1] ??
        error.message;

      setErro(mensagem);
      setLoading(false);
      return;
    }

    // Se o Supabase já iniciou sessão imediata, leva direto para o primeiro acesso (/onboarding)
    if (data.session) {
      router.push('/onboarding');
      router.refresh();
      return;
    }

    setSucesso(true);
    setTimeout(() => router.push('/login'), 2500);
  }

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
          Crie sua conta de voluntário para escolher seus departamentos e acompanhar suas escalas.
        </p>
      </div>

      {/* ── PAINEL ESQUERDO (DESKTOP): Branding & Como Funciona ── */}
      <div className="hidden lg:flex lg:w-[46%] xl:w-[44%] bg-creative-dark relative overflow-hidden flex-col justify-between p-12 xl:p-16 text-white">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-[-10%] right-[-10%] w-[70%] h-[70%] bg-blue-500/20 blur-[120px] rounded-full" />
          <div className="absolute bottom-[-10%] left-[-10%] w-[70%] h-[70%] bg-indigo-500/10 blur-[120px] rounded-full" />
        </div>

        <div className="relative z-10">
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
            Faça parte da <br />
            <span className="text-blue-400">Equipe Creative.</span>
          </h1>
          <p className="text-white/70 text-base leading-relaxed max-w-md">
            Cadastre-se gratuitamente para escolher os departamentos em que deseja servir e acompanhar todas as escalas do mês.
          </p>

          {/* Passo a passo claro */}
          <div className="mt-10 space-y-3.5 max-w-md">
            {[
              {
                titulo: '1. Crie seu acesso',
                desc: 'Informe seu nome, e-mail e defina uma senha segura.',
              },
              {
                titulo: '2. Configure seu perfil e departamentos',
                desc: 'No primeiro acesso, adicione sua foto e escolha até 2 departamentos para servir.',
              },
              {
                titulo: '3. Informe sua disponibilidade',
                desc: 'Marque os cultos em que está disponível e receba lembretes por e-mail antes da sua escala.',
              },
            ].map((etapa, idx) => (
              <div
                key={idx}
                className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-2xl p-4"
              >
                <CheckCircle2 size={18} className="text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-bold text-white">{etapa.titulo}</h3>
                  <p className="text-xs text-white/65 mt-0.5 leading-relaxed">{etapa.desc}</p>
                </div>
              </div>
            ))}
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

      {/* ── PAINEL DIREITO: Formulário de Cadastro ── */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10 xl:p-16">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Cadastro de Voluntário
            </h2>
            <p className="text-slate-500 mt-1.5 text-sm sm:text-base">
              Crie sua conta no Creative Hub. Se você já tem login criado, basta{' '}
              <Link href="/login" className="text-blue-600 font-semibold hover:underline">
                entrar aqui
              </Link>
              .
            </p>
          </div>

          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50">
            {sucesso ? (
              <div className="flex flex-col items-center gap-4 py-6 text-center">
                <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center">
                  <ShieldCheck size={34} className="text-emerald-600" />
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  Conta criada com sucesso!
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Redirecionando para o login para você concluir a configuração do seu perfil...
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Nome */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-nome"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Nome de exibição
                  </label>
                  <input
                    id="reg-nome"
                    type="text"
                    placeholder="Como você quer ser chamado"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
                    required
                    autoComplete="name"
                  />
                </div>

                {/* E-mail */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-email"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    E-mail
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    placeholder="seuemail@exemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
                    required
                    autoComplete="email"
                  />
                </div>

                {/* Senha */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Senha
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Mínimo 6 caracteres"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-4 py-3.5 pr-12 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
                      required
                      autoComplete="new-password"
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

                {/* Confirmar Senha */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="reg-confirm"
                    className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
                  >
                    Confirmar senha
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      placeholder="Repita a senha"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      className="w-full px-4 py-3.5 pr-12 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-600 outline-none transition-all"
                      required
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm(!showConfirm)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      aria-label={showConfirm ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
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
                  id="register-submit"
                  type="submit"
                  disabled={loading}
                  className="w-full bg-slate-900 text-white text-sm font-bold py-4 rounded-xl shadow-lg shadow-slate-900/15 hover:bg-slate-800 transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed mt-2"
                >
                  {loading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Criando conta...
                    </>
                  ) : (
                    <>
                      Criar Conta de Voluntário
                      <UserPlus size={18} />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          <p className="text-center text-sm text-slate-500 font-medium">
            Já possui uma conta?{' '}
            <Link
              href="/login"
              className="text-slate-900 hover:underline font-bold"
            >
              Fazer login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
