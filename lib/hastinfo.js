import { horseKey } from './rek';
// Fakta om hästarna i en omgång från ATG, som rader till tabellen hastinfo
export const hastinfoRader = (spel) => (spel?.lopp || []).flatMap((l) => l.hastar).filter((h) => h.info && h.name)
  .map((h) => ({ horse_kort: horseKey(h.name), namn: h.name, data: h.info, uppdaterad: new Date().toISOString() }));
