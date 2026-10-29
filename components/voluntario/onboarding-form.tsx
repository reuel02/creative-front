'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Check, Loader2, UserCheck } from 'lucide-react';
import VoluntarioAvatar, { comprimirImagemParaAvatar } from '@/components/voluntario-avatar';

const MAX_DEPARTAMENTOS = 2;

interface Props {
  nomeInicial: string;
  email?: string;
  departamentos: { id: number; nome: string }[];
}

export default function OnboardingForm({ nomeInicial, email, departamentos }: Props) {
  const router = useRouter();
  const inputFileRef = useRef<HTMLInputElement | null>(null);

  const [nome, setNome] = useState(nomeInicial);
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function alternar(id: number) {
    setSelecionados((prev) => {
      if (prev.includes(id)) return prev.filter((d) => d !== id);
      if (prev.length >= MAX_DEPARTAMENTOS) return prev;
      return [...prev, id];
    });
  }

  async function handleUploadFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setErro(null);
    setUploadingFoto(true);

    try {
      const comprimido = await comprimirImagemParaAvatar(file);
      const formData = new FormData();
      formData.append('file', comprimido, 'avatar.webp');

      const res = await fetch('/api/perfil/avatar', {
        method: 'POST',
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar foto');

      setFotoUrl(json.foto_url);
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao enviar foto.');
    } finally {
      setUploadingFoto(false);
      if (inputFileRef.current) inputFileRef.current.value = '';
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);

    if (!nome.trim()) return setErro('Informe seu nome de exibição.');
    if (selecionados.length < 1) return setErro('Escolha ao menos um departamento.');

    setLoading(true);
    try {
      const res = await fetch('/api/perfil', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: nome.trim(),
          departamentos: selecionados,
          foto_url: fotoUrl,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErro(json.error || 'Erro ao concluir cadastro.');
        setLoading(false);
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setErro('Não foi possível salvar seu perfil. Tente novamente.');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4 font-sans">
      <form
        onSubmit={salvar}
        className="w-full max-w-lg bg-white border border-gray-200 rounded-3xl p-6 sm:p-10 shadow-sm flex flex-col gap-6"
      >
        <div className="flex flex-col gap-2">
          <div className="inline-flex items-center gap-2 self-start bg-slate-100 text-slate-700 text-xs font-bold px-3 py-1.5 rounded-full">
            <UserCheck size={14} />
            Primeiro Acesso · Creative Hub
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight">
            Configure seu Perfil
          </h1>
          <p className="text-sm text-gray-500">
            Defina seu nome de exibição, adicione uma foto de perfil e escolha até 2 departamentos em que deseja servir.
          </p>
        </div>

        {/* Foto de perfil (opcional no primeiro acesso) */}
        <div className="flex items-center gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl">
          <div className="relative">
            <VoluntarioAvatar
              nome={nome || email || 'Voluntário'}
              fotoUrl={fotoUrl}
              size="lg"
            />
            <button
              type="button"
              onClick={() => inputFileRef.current?.click()}
              disabled={uploadingFoto}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gray-900 text-white flex items-center justify-center shadow hover:bg-gray-800 transition-colors cursor-pointer"
              aria-label="Enviar foto"
            >
              {uploadingFoto ? <Loader2 size={12} className="animate-spin" /> : <Camera size={12} />}
            </button>
            <input
              ref={inputFileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUploadFoto}
              className="hidden"
            />
          </div>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-bold text-gray-900">Foto de perfil</span>
            <span className="text-xs text-gray-500">
              Aparecerá na lista da sua equipe e nas escalas
            </span>
            <button
              type="button"
              onClick={() => inputFileRef.current?.click()}
              disabled={uploadingFoto}
              className="text-xs font-semibold text-blue-600 hover:underline self-start mt-0.5 cursor-pointer"
            >
              {uploadingFoto ? 'Enviando...' : fotoUrl ? 'Trocar foto' : 'Escolher foto'}
            </button>
          </div>
        </div>

        {/* Nome */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="nome" className="text-sm font-semibold text-gray-700">
            Como você quer ser chamado no sistema? <span className="text-red-500">*</span>
          </label>
          <input
            id="nome"
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Seu nome e sobrenome"
            className="border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-200"
            required
          />
        </div>

        {/* Departamentos */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-semibold text-gray-700">
              Em quais departamentos você quer servir? <span className="text-red-500">*</span>
            </label>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600">
              {selecionados.length}/{MAX_DEPARTAMENTOS}
            </span>
          </div>
          <p className="text-xs text-gray-400">Escolha no mínimo 1 e no máximo {MAX_DEPARTAMENTOS} departamentos.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1">
            {departamentos.map((d) => {
              const marcado = selecionados.includes(d.id);
              const desabilitado = !marcado && selecionados.length >= MAX_DEPARTAMENTOS;
              return (
                <label
                  key={d.id}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all ${
                    marcado
                      ? 'border-gray-900 bg-gray-900 text-white'
                      : 'border-gray-200 hover:bg-gray-50 text-gray-900'
                  } ${desabilitado ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={desabilitado}
                    onChange={() => alternar(d.id)}
                    className="sr-only"
                  />
                  <div
                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                      marcado ? 'bg-white text-gray-900 border-white' : 'border-gray-300 bg-white'
                    }`}
                  >
                    {marcado && <Check size={11} strokeWidth={3} />}
                  </div>
                  <span className="font-semibold">{d.nome}</span>
                </label>
              );
            })}
          </div>
        </div>

        {erro && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">{erro}</div>
        )}

        <button
          type="submit"
          disabled={loading || uploadingFoto}
          className="flex items-center justify-center gap-2 bg-gray-900 text-white text-sm font-bold py-3.5 rounded-xl hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          Salvar e acessar o Creative Hub
        </button>
      </form>
    </div>
  );
}
