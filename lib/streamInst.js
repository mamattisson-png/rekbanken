// Stream-inställningar sparas på användarens konto (följer med mellan datorer).
import { supabase } from './supabase';

export const STANDARD = {
  program: 'Rekbanken',
  farg: '#e8833a',
  logo: '',
  starttext: 'Dagens omgång',
  sluttext: 'Tack för i kväll!'
};

export async function lasStreamInst() {
  const { data } = await supabase.auth.getUser();
  return { ...STANDARD, ...(data.user?.user_metadata?.stream || {}) };
}

export async function sparaStreamInst(inst) {
  const { error } = await supabase.auth.updateUser({ data: { stream: inst } });
  return error;
}
