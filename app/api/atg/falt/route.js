// Tillfällig kontroll av vilka fält ATG skickar för ett spel (letar efter omstartsinformation). Tas bort efteråt.
import { faltOmstart } from '@/lib/atg';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const id = new URL(req.url).searchParams.get('game');
  if (!id) return Response.json({ fel: 'game saknas' }, { status: 400 });
  try { return Response.json(await faltOmstart(id)); } catch (e) { return Response.json({ fel: e.message }, { status: 500 }); }
}
