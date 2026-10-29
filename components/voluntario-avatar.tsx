'use client';

import { useState } from 'react';

export function getIniciais(nome: string): string {
  const limpo = (nome || '').trim();
  if (!limpo) return 'U';
  const partes = limpo.split(/\s+/);
  if (partes.length >= 2) {
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }
  return limpo.substring(0, 2).toUpperCase();
}

/**
 * Extrai a URL da foto de perfil de um voluntário ou usuário.
 * Compatível tanto com coluna `foto_url` quanto com URL gravada em `telefone`.
 */
export function getFotoVoluntario(item?: {
  foto_url?: string | null;
  telefone?: string | null;
} | null): string | null {
  if (!item) return null;
  if (item.foto_url && item.foto_url.startsWith('http')) return item.foto_url;
  if (item.telefone && item.telefone.startsWith('http')) return item.telefone;
  return null;
}

/**
 * Redimensiona e comprime uma imagem no navegador para até 512x512 (WebP/JPEG)
 * antes do upload, garantindo envio rápido e abaixo do limite de 2MB do Storage.
 */
export async function comprimirImagemParaAvatar(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 512;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else resolve(file);
        },
        'image/webp',
        0.85
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Não foi possível processar a imagem selecionada.'));
    };

    img.src = url;
  });
}

interface VoluntarioAvatarProps {
  nome: string;
  fotoUrl?: string | null;
  telefone?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<VoluntarioAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 text-2xl',
};

export default function VoluntarioAvatar({
  nome,
  fotoUrl,
  telefone,
  size = 'md',
  className = '',
}: VoluntarioAvatarProps) {
  const [erroImg, setErroImg] = useState(false);
  const url = !erroImg ? getFotoVoluntario({ foto_url: fotoUrl, telefone }) : null;
  const sizeClass = SIZE_CLASSES[size];

  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={nome || 'Foto de perfil'}
        onError={() => setErroImg(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 border border-gray-200 bg-gray-100 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-full bg-slate-200 text-slate-700 font-bold flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={nome || 'Usuário'}
    >
      {getIniciais(nome)}
    </div>
  );
}

