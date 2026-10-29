/**
 * app/api/perfil/avatar/route.ts
 *
 * POST /api/perfil/avatar
 *
 * Recebe um arquivo de imagem via FormData ('file'), envia para o bucket público
 * `avatars` do Supabase Storage e grava a URL pública no perfil do usuário.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getContexto } from '@/lib/auth/perfil';
import { createAdminClient } from '@/lib/supabase/admin';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 2 * 1024 * 1024; // 2MB

export async function POST(request: NextRequest) {
  const { uid } = await getContexto();
  if (!uid) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado.' }, { status: 400 });
    }

    const contentType = file.type || 'image/webp';
    if (!ALLOWED_TYPES.includes(contentType)) {
      return NextResponse.json(
        { error: 'Formato inválido. Envie uma imagem JPG, PNG ou WebP.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE) {
      return NextResponse.json(
        { error: 'A imagem deve ter no máximo 2MB.' },
        { status: 400 }
      );
    }

    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/jpeg' ? 'jpg' : 'webp';
    const filePath = `creative/${uid}-${Date.now()}.${ext}`;
    const arrayBuffer = await file.arrayBuffer();

    const admin = createAdminClient();
    const { error: uploadErr } = await admin.storage
      .from('avatars')
      .upload(filePath, Buffer.from(arrayBuffer), {
        contentType,
        upsert: true,
      });

    if (uploadErr) {
      throw uploadErr;
    }

    const { data: pub } = admin.storage.from('avatars').getPublicUrl(filePath);
    const publicUrl = pub.publicUrl;

    // Atualiza também no registro do voluntário (se já existir) e no auth.users
    await Promise.all([
      admin.from('voluntarios').update({ telefone: publicUrl }).eq('user_id', uid),
      admin.auth.admin.updateUserById(uid, {
        user_metadata: { avatar_url: publicUrl },
      }),
    ]);

    return NextResponse.json({ foto_url: publicUrl });
  } catch (error) {
    console.error('Erro no upload de avatar:', error);
    const message =
      error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
        ? error.message
        : 'Não foi possível enviar a foto de perfil.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

