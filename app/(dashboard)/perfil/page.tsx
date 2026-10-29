'use client';

import { Camera, Check, Loader2, Shield, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePerfil } from '@/components/perfil-provider';
import { ROLE_LABEL, type Role } from '@/lib/permissoes';
import VoluntarioAvatar, { comprimirImagemParaAvatar } from '@/components/voluntario-avatar';

const MESES_PT: Record<number, string> = {
  1: 'Janeiro',  2: 'Fevereiro', 3: 'Março',    4: 'Abril',
  5: 'Maio',     6: 'Junho',     7: 'Julho',    8: 'Agosto',
  9: 'Setembro', 10: 'Outubro',  11: 'Novembro', 12: 'Dezembro',
};

const MAX_DEPARTAMENTOS = 2;

interface DepartamentoItem {
  id: number;
  nome: string;
}

interface DadosPerfil {
  id: string;
  email: string;
  nome: string;
  role: Role;
  criado_em: string | null;
  foto_url: string | null;
  departamentos: number[];
  todos_departamentos: DepartamentoItem[];
}

function formatarData(isoDate: string | null): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getDate()} de ${MESES_PT[d.getMonth() + 1]} de ${d.getFullYear()}`;
}

export default function PerfilPage() {
  const router = useRouter();
  const contexto = usePerfil();
  const inputFileRef = useRef<HTMLInputElement | null>(null);

  const [dados, setDados] = useState<DadosPerfil | null>(null);
  const [nome, setNome] = useState('');
  const [fotoUrl, setFotoUrl] = useState<string | null>(null);
  const [selecionados, setSelecionados] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);

  useEffect(() => {
    async function carregar() {
      try {
        const res = await fetch('/api/perfil');
        if (!res.ok) throw new Error('Falha ao carregar perfil');
        const json = (await res.json()) as DadosPerfil;
        setDados(json);
        setNome(json.nome || '');
        setFotoUrl(json.foto_url || null);
        setSelecionados(json.departamentos || []);
      } catch (e) {
        console.error(e);
        setErro('Não foi possível carregar as informações do seu perfil.');
      } finally {
        setLoading(false);
      }
    }
    carregar();
  }, []);

  function alternarDepartamento(id: number) {
    setSucesso(null);
    setErro(null);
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
    setSucesso(null);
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
      if (!res.ok) {
        throw new Error(json.error || 'Erro ao enviar foto');
      }

      setFotoUrl(json.foto_url);
      setSucesso('Foto de perfil atualizada com sucesso!');
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao enviar foto de perfil.');
    } finally {
      setUploadingFoto(false);
      if (inputFileRef.current) inputFileRef.current.value = '';
    }
  }

  async function handleSalvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSucesso(null);

    if (!nome.trim()) {
      setErro('Informe seu nome de exibição no sistema.');
      return;
    }

    const papel = dados?.role ?? contexto.role;
    if (papel === 'voluntario' && selecionados.length < 1) {
      setErro('Selecione ao menos 1 departamento em que você tem interesse em servir.');
      return;
    }

    setSalvando(true);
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
        throw new Error(json.error || 'Erro ao salvar perfil');
      }

      setSucesso('Perfil atualizado com sucesso!');
      router.refresh();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao salvar alterações.');
    } finally {
      setSalvando(false);
    }
  }

  const papel = dados?.role ?? contexto.role;

  return (
    <div className="flex flex-col gap-8 w-full max-w-4xl mx-auto">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
          Meu Perfil
        </h1>
        <p className="text-gray-500">
          Gerencie sua foto, nome de exibição, função e departamentos em que deseja servir
        </p>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-12 text-sm font-medium text-gray-500">
          <Loader2 size={18} className="animate-spin" />
          Carregando perfil...
        </div>
      )}

      {!loading && dados && (
        <form
          onSubmit={handleSalvar}
          className="bg-white border border-gray-200 rounded-3xl p-6 sm:p-10 shadow-sm flex flex-col gap-8"
        >
          {/* Topo: Foto de Perfil + Nome + Função */}
          <div className="flex flex-col sm:flex-row items-center gap-6 pb-8 border-b border-slate-100">
            <div className="relative group">
              <VoluntarioAvatar
                nome={nome || dados.email || 'Usuário'}
                fotoUrl={fotoUrl}
                size="xl"
                className="ring-4 ring-slate-100 shadow-md"
              />
              <button
                type="button"
                onClick={() => inputFileRef.current?.click()}
                disabled={uploadingFoto}
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
                title="Alterar foto de perfil"
                aria-label="Alterar foto de perfil"
              >
                {uploadingFoto ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Camera size={15} />
                )}
              </button>
              <input
                ref={inputFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleUploadFoto}
                className="hidden"
              />
            </div>

            <div className="flex flex-col items-center sm:items-start gap-2 text-center sm:text-left flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  {nome.trim() || 'Sem nome definido'}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1 rounded-full uppercase tracking-wider">
                  <Shield size={12} />
                  {ROLE_LABEL[papel]}
                </span>
              </div>
              <p className="text-sm text-slate-500">{dados.email}</p>
              <button
                type="button"
                onClick={() => inputFileRef.current?.click()}
                disabled={uploadingFoto}
                className="text-xs font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 mt-1 cursor-pointer disabled:opacity-50"
              >
                {uploadingFoto
                  ? 'Enviando nova foto...'
                  : fotoUrl
                    ? 'Trocar foto de perfil'
                    : 'Adicionar foto de perfil'}
              </button>
            </div>
          </div>

          {/* Campos editáveis */}
          <div className="grid grid-cols-1 gap-6">
            {/* Nome de Exibição */}
            <div className="flex flex-col gap-2">
              <label htmlFor="perfil-nome" className="text-sm font-bold text-slate-700">
                Nome de exibição no sistema <span className="text-red-500">*</span>
              </label>
              <input
                id="perfil-nome"
                type="text"
                value={nome}
                onChange={(e) => {
                  setNome(e.target.value);
                  setSucesso(null);
                }}
                placeholder="Como você quer aparecer nas escalas e equipes"
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-sm focus:bg-white focus:ring-2 focus:ring-slate-900/10 focus:border-slate-900 outline-none transition-all"
                required
              />
              <p className="text-xs text-slate-400">
                Este é o nome que aparecerá para os líderes e colegas nas escalas.
              </p>
            </div>

            {/* Departamentos de interesse */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-700">
                  Departamentos em que tenho interesse em ser escalado
                  {papel === 'voluntario' && <span className="text-red-500"> *</span>}
                </label>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  {selecionados.length}/{MAX_DEPARTAMENTOS} selecionados
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Você pode escolher até {MAX_DEPARTAMENTOS} departamentos para atuar como voluntário.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-1">
                {dados.todos_departamentos.map((dept) => {
                  const marcado = selecionados.includes(dept.id);
                  const desabilitado = !marcado && selecionados.length >= MAX_DEPARTAMENTOS;

                  return (
                    <label
                      key={dept.id}
                      className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border text-sm transition-all ${
                        marcado
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                          : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100'
                      } ${desabilitado ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
                    >
                      <input
                        type="checkbox"
                        checked={marcado}
                        disabled={desabilitado}
                        onChange={() => alternarDepartamento(dept.id)}
                        className="sr-only"
                      />
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                          marcado
                            ? 'bg-white text-slate-900 border-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {marcado && <Check size={13} strokeWidth={3} />}
                      </div>
                      <span className="font-semibold truncate">{dept.nome}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Informações de conta (somente leitura) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
            <div className="flex flex-col gap-1 bg-slate-50 p-4 rounded-2xl">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Função no Sistema
              </span>
              <span className="text-sm font-bold text-slate-900">{ROLE_LABEL[papel]}</span>
            </div>
            <div className="flex flex-col gap-1 bg-slate-50 p-4 rounded-2xl">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                E-mail de Acesso
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">{dados.email}</span>
            </div>
            <div className="flex flex-col gap-1 bg-slate-50 p-4 rounded-2xl">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Membro desde
              </span>
              <span className="text-sm font-bold text-slate-900">
                {formatarData(dados.criado_em)}
              </span>
            </div>
          </div>

          {/* Feedback */}
          {erro && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
              {erro}
            </div>
          )}

          {sucesso && (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm px-4 py-3 rounded-xl">
              <Sparkles size={16} className="shrink-0" />
              <span>{sucesso}</span>
            </div>
          )}

          {/* Botão salvar */}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={salvando || uploadingFoto}
              className="w-full sm:w-auto px-8 py-3.5 bg-slate-900 text-white text-sm font-bold rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {salvando && <Loader2 size={16} className="animate-spin" />}
              {salvando ? 'Salvando alterações...' : 'Salvar alterações'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
