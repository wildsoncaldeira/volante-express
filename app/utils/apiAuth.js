// app/utils/apiAuth.js — autenticação das rotas de API (somente servidor).
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { requireAdmin } from './botSupabase';

const erro = (status, message) => NextResponse.json({ error: message }, { status });

// Qualquer usuário logado no app (instaladores inclusive).
// Não usa a allowlist ADMIN_EMAILS de propósito.
export async function bloquearSemLogin(req) {
  const header = req.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return erro(401, 'Não autenticado');
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false } }
  );
  const { data, error } = await supabase.auth.getUser(token);
  return error || !data?.user ? erro(401, 'Sessão inválida') : null;
}

// Somente e-mails listados em ADMIN_EMAILS.
export async function bloquearSemAdmin(req) {
  try {
    await requireAdmin(req);
    return null;
  } catch (e) {
    return erro(e.status || 500, e.message);
  }
}

// Confere um segredo de webhook. Enquanto a variável não existir no servidor,
// a chamada é aceita (para não quebrar a integração) e um aviso vai para o log.
export function bloquearSemSegredo(nomeVariavel, recebido) {
  const esperado = process.env[nomeVariavel];
  if (!esperado) {
    console.warn(`[segurança] ${nomeVariavel} não configurado: webhook aceito sem verificação.`);
    return null;
  }
  const a = Buffer.from(String(recebido || ''));
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b) ? null : erro(401, 'Não autorizado');
}
