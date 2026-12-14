// app/utils/apiFetch.js — fetch para as rotas internas, com o token do usuário logado.
import { createBrowserClient } from '@supabase/ssr';

export async function apiFetch(url, options = {}) {
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const { data: { session } } = await supabase.auth.getSession();
  const headers = { ...(options.headers || {}) };
  if (session) headers.Authorization = `Bearer ${session.access_token}`;
  return fetch(url, { ...options, headers });
}
