// Tolkar dokument (HTML från Word via mammoth, eller inklistrad text) till rekar.
// Samma regler som skriptet som läste in Trav-mappen.
import { horseKey } from './rek';

const BANOR = ['Solvalla', 'Åby', 'Jägersro', 'Bergsåker', 'Romme', 'Mantorp', 'Axevalla', 'Halmstad', 'Kalmar', 'Färjestad',
  'Gävle', 'Örebro', 'Eskilstuna', 'Umåker', 'Bollnäs', 'Rättvik', 'Dannero', 'Visby', 'Östersund', 'Boden', 'Skellefteå',
  'Lindesberg', 'Hagmyren', 'Tingsryd', 'Åmål', 'Arvika', 'Vaggeryd', 'Bjerke', 'Charlottenlund', 'Vincennes', 'Sundbyholm',
  'Oviken', 'Lycksele', 'Hoting', 'Karlshamn', 'Solänget', 'Jarlsberg', 'Momarken', 'Årjäng', 'Orkla', 'Forus', 'Bro Park'];
const ALIAS = { manntorp: 'Mantorp', bergdåker: 'Bergsåker', elitlopp: 'Solvalla' };
const RE_AVD = /^\s*(avdelning\s*\d+|avd\.?\s*\d+|v\d{1,2}\s*-\s*\d+|dd\s*-\s*\d+|gs75\s*-\s*\d+|lopp\s*\d+)\b/i;
const RE_GAME = /\b(V\d{1,2}|GS75|DD)\b/i;
const STOP = ['vinnare', 'placering', 'rank', 'men ', 'och ', 'kan ', 'det ', 'den ', 'jag ', 'spets', 'skräll', 'fjolår', 'repris', 'rygg', 'tips', 'spik', 'chans', 'streck', 'system', 'obs'];
const SMA = '(?:of|am|de|la|le|du|di|da|del|the|and|van|von|i|en|my|is|in|on|at|a)';
const NAMN = "[A-ZÅÄÖÉ0-9][\\w'’´`.]*(?:\\s+(?:" + SMA + "|[A-ZÅÄÖÉ0-9][\\w'’´`.]*)){0,4}";
const RE_NR_RAD = new RegExp('^(\\d{1,2})\\s*[.)]?\\s*(' + NAMN + ')\\s*(?:[,:]|\\s-|-\\s|–)?\\s*(.*)$', 'u');
const RE_STRECK_RAD = new RegExp('^(' + NAMN + ')\\s*(?:-|–)\\s*(\\S.*)$', 'u');

const clean = (s) => (s || '').replace(/ /g, ' ').replace(/\\!/g, '!').replace(/\s+/g, ' ').trim();
const arStopp = (n) => STOP.some((w) => n.toLowerCase().startsWith(w));
const rensaNamn = (n) => clean(n).replace(/^\s*\d{1,2}\s*[.)]?\s*/, '').replace(/\(struken\)/i, '').replace(/^[\s,.\-:*–]+|[\s,.\-:*–]+$/g, '').trim();

function normLopp(label) {
  label = clean(label);
  const m = label.match(/^av(?:d|delning)\.?\s*(\d+)$/i);
  if (m) return 'Avd ' + m[1];
  label = label.replace(/\s*-\s*/g, '-');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function metaFranTitel(titel, reservDatum) {
  let datum = null;
  const m = titel.match(/(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)/);
  if (m) {
    const d = new Date(Date.UTC(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    if (d.getUTCMonth() === Number(m[2]) - 1) datum = d.toISOString().slice(0, 10);
  }
  let bana = BANOR.find((b) => new RegExp('(?<![a-zåäö])' + b + '(?![a-zåäö])', 'i').test(titel)) || '';
  if (!bana) bana = Object.entries(ALIAS).find(([k]) => titel.toLowerCase().includes(k))?.[1] || '';
  const g = titel.match(RE_GAME);
  return { datum: datum || reservDatum || '', bana, spel: g ? g[1].toUpperCase() : '' };
}

// Gör om HTML eller text till block: { text, lead (fetstil i början), rest, fetaNamn[] }
function blockFranHtml(html) {
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html');
  const ut = [];
  doc.body.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6').forEach((el) => {
    if (el.querySelector('p, li')) return; // bara innersta block
    // Rader med <br> blir egna block utan fetstilsinfo
    if (el.querySelector('br')) {
      el.innerHTML.split(/<br\s*\/?>/i).forEach((del) => {
        const t = new DOMParser().parseFromString('<div>' + del + '</div>', 'text/html').body.textContent;
        ut.push({ text: clean(t), lead: '', rest: clean(t), fetaNamn: [], plain: true });
      });
      return;
    }
    let lead = '', rest = '', iLead = true;
    const feta = [];
    let cur = '';
    const walk = (node, bold) => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          const t = n.textContent;
          if (bold) cur += t; else if (cur) { feta.push(cur); cur = ''; }
          if (iLead && (bold || !t.trim())) lead += t; else { iLead = false; rest += t; }
        } else if (n.nodeType === 1) {
          walk(n, bold || ['STRONG', 'B'].includes(n.tagName));
        }
      }
    };
    walk(el, false);
    if (cur) feta.push(cur);
    ut.push({ text: clean(el.textContent), lead: clean(lead), rest, fetaNamn: feta.map(rensaNamn).filter((h) => h.length >= 3 && /[A-Za-zÅÄÖåäö]/.test(h) && !RE_AVD.test(h) && !arStopp(h)) });
  });
  return ut;
}

const blockFranText = (text) => text.split('\n').map((t) => ({ text: clean(t), lead: '', rest: clean(t), fetaNamn: [], plain: true }));

export function tolkaDokument({ html, text, titel, reservDatum }) {
  const meta = metaFranTitel(titel || '', reservDatum);
  const block = html ? blockFranHtml(html) : blockFranText(text || '');
  let lopp = '';
  const rekar = new Map();

  const add = (hast, txt) => {
    hast = rensaNamn(hast);
    txt = clean(txt).replace(/^[-–,:\s]+/, '');
    if (hast.length < 2 || !/[A-Za-zÅÄÖåäö]/.test(hast) || arStopp(hast)) return;
    const k = lopp + '|' + hast.toLowerCase();
    if (!rekar.has(k)) rekar.set(k, { horse: hast, lopp, delar: [] });
    if (txt && !rekar.get(k).delar.includes(txt)) rekar.get(k).delar.push(txt);
  };

  for (const b of block) {
    const t = b.text;
    if (!t || /^[.…\-_ 0-9m]+$/.test(t)) continue;
    const m = t.replace(/^[^\wåäöÅÄÖ]+/, '').match(RE_AVD);
    if (m && t.length < 60) { lopp = normLopp(m[1]); continue; }

    if (b.lead && !RE_AVD.test(b.lead)) {
      if (/^\d{1,2}\s*[.)]?$/.test(b.lead)) {
        if (b.fetaNamn[0]) add(b.fetaNamn[0], t.split(b.fetaNamn[0]).slice(1).join(b.fetaNamn[0]));
        continue;
      }
      const namn = rensaNamn(b.lead);
      if (arStopp(namn)) continue;
      if (b.lead.split(/\s+/).length <= 6) {
        let rest = clean(b.rest).replace(/^[-–,:\s]+/, '');
        if (/^[a-zåäö]/.test(rest)) rest = namn + ' ' + rest;
        add(b.lead, rest);
        continue;
      }
    }
    if (lopp && !b.lead) {
      const nm = t.match(RE_NR_RAD) || t.match(RE_STRECK_RAD);
      if (nm) {
        const nr = nm.length === 4;
        const namn = (nr ? nm[2] : nm[1]).replace(/\.$/, '');
        let rest = (nr ? nm[3] : nm[2]).trim().replace(/^[-–,:\s]+/, '');
        if (!arStopp(namn) && namn.length >= 3 && rest) {
          if (/^[a-zåäö]/.test(rest)) rest = namn + ' ' + rest;
          add(namn, rest);
          continue;
        }
      }
    }
    if (lopp) for (const h of b.fetaNamn) add(h, t);
  }

  const rader = [];
  const BETYG = ['Stark', 'Intressant', 'Neutral', 'Varning'];
  for (const r of rekar.values()) {
    if (!r.delar.length) continue;
    const race = /^(v\d|dd|gs75)/i.test(r.lopp) ? r.lopp : [meta.spel, r.lopp].filter(Boolean).join(' ');
    let comment = r.delar.join(' | ').replace(new RegExp('^' + r.horse.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+(?=\\[)', 'i'), '');
    // Rekbankens egna Word-filer: "[Stark, Rank 2] kommentar"
    let rating = null, rank = null;
    const tm = comment.match(/^\[([^\]]+)\]\s*/);
    if (tm) {
      for (const del of tm[1].split(',').map((x) => x.trim())) {
        const b = BETYG.find((x) => x.toLowerCase() === del.toLowerCase()) || { a: 'Stark', b: 'Intressant', c: 'Varning' }[del.toLowerCase()];
        const rk = del.match(/^rank\s*(\d{1,2})$/i);
        if (b) rating = b; else if (rk) rank = Number(rk[1]);
      }
      if (rating || rank) comment = comment.slice(tm[0].length);
    }
    rader.push({ horse: r.horse, key: horseKey(r.horse), race, comment, rating, rank });
  }
  return { meta, rader };
}
