// Länk till loppet på atg.se (startlista, resultat och reprisen när loppet är kört)
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function atgLopp(datum, bana, loppNr) {
  if (!datum || !bana || !loppNr) return null;
  return `https://www.atg.se/spel/${String(datum).slice(0, 10)}/vinnare/${slug(bana)}/lopp/${loppNr}`;
}
