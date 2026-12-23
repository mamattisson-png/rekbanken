// Valbart utseende: 'ljust' (standard) eller 'mork' (mörkt i Travpuls färger). Sparas i webbläsaren.
export const TEMAN = [{ id: 'ljust', namn: 'Ljust' }, { id: 'mork', namn: 'Mörkt · Travpuls' }];
export function lasTema() { try { return localStorage.getItem('tema') === 'mork' ? 'mork' : 'ljust'; } catch { return 'ljust'; } }
export function sattTema(t) {
  try { localStorage.setItem('tema', t); } catch {}
  if (t === 'mork') document.documentElement.dataset.tema = 'mork'; else delete document.documentElement.dataset.tema;
}
