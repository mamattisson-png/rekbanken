import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost',
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'saknas',
  // Håll inloggningen kvar: sparas i webbläsaren och förnyas automatiskt
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
