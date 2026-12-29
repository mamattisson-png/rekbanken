'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

// Fri textruta som klarar fet stil. Texten sparas som vanlig text där fet stil skrivs **så här**.
// Hästnamnen på rader som "3. Glory Forever - ..." visas alltid i fet stil (bara på skärmen, inte i texten).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const RE_HAST = /^(\s*\d{1,2}\s*[.)]\s*)(.*?)(\s[-–](?:\s|$).*|$)/;

function fet(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); }
function radHtml(rad) {
  if (!rad) return '<br>';
  const m = rad.match(RE_HAST);
  if (m && m[2].trim()) return esc(m[1]) + '<b class="rt-hast">' + fet(m[2]) + '</b>' + fet(m[3]);
  return fet(rad);
}
export function tillHtml(text) { return String(text || '').split('\n').map((r) => '<div>' + radHtml(r) + '</div>').join(''); }

// DOM -> text med **fet**
function nodText(n) {
  if (n.nodeType === 3) return n.nodeValue.replace(/\u00a0/g, ' ');
  if (n.nodeName === 'BR') return n.nextSibling ? '\n' : '';
  let inne = '';
  for (const c of n.childNodes) inne += nodText(c);
  const arFet = (n.nodeName === 'STRONG' || n.nodeName === 'B' || (n.style && (n.style.fontWeight === 'bold' || Number(n.style.fontWeight) >= 600))) && !n.classList?.contains('rt-hast');
  return arFet && inne.trim() ? '**' + inne + '**' : inne;
}
function lasText(rot) {
  const rader = [];
  let lös = '';
  for (const c of rot.childNodes) {
    if (c.nodeName === 'DIV' || c.nodeName === 'P') { if (lös) { rader.push(lös); lös = ''; } rader.push(nodText(c)); }
    else if (c.nodeName === 'BR') { rader.push(lös); lös = ''; }
    else lös += nodText(c);
  }
  if (lös || !rader.length) rader.push(lös);
  return rader.join('\n').replace(/\*\*\*\*/g, '');
}

// Markören som (radindex, tecken in i raden) i den synliga texten
function hamtaMarkor(rot) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !rot.contains(sel.anchorNode)) return null;
  let rad = sel.anchorNode;
  while (rad && rad.parentNode !== rot) rad = rad.parentNode;
  if (!rad) return null;
  const idx = [...rot.childNodes].indexOf(rad);
  const r = document.createRange(); r.selectNodeContents(rad); r.setEnd(sel.anchorNode, sel.anchorOffset);
  return { idx, pos: r.toString().length };
}
function sattMarkor(rot, m) {
  if (!m) return;
  const rad = rot.childNodes[Math.min(m.idx, rot.childNodes.length - 1)];
  if (!rad) return;
  const w = document.createTreeWalker(rad, NodeFilter.SHOW_TEXT);
  let kvar = m.pos, n, sist = null;
  while ((n = w.nextNode())) { sist = n; if (kvar <= n.length) break; kvar -= n.length; }
  const r = document.createRange();
  if (n) r.setStart(n, Math.max(0, kvar)); else if (sist) r.setStart(sist, sist.length); else r.setStart(rad, 0);
  r.collapse(true);
  const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
}
// Synlig position i hela texten (för att veta vilken avdelning man skriver i)
function synligPos(rot) {
  const m = hamtaMarkor(rot);
  if (!m) return null;
  const rader = lasText(rot).split('\n');
  let p = 0;
  for (let i = 0; i < m.idx && i < rader.length; i++) p += rader[i].length + 1;
  return p + m.pos;
}

const RikText = forwardRef(function RikText({ value, onChange, onMarkor, onKeyDown, style }, ref) {
  const el = useRef(null);
  const senast = useRef(null); // texten vi själva skickade senast
  const timer = useRef(null);
  // Egen ångra-historik (rutan ritas om, så webbläsarens egen ångra fungerar dåligt)
  const hist = useRef({ bak: [], fram: [], tid: 0 });

  useImperativeHandle(ref, () => ({ fet: () => { el.current?.focus(); document.execCommand('bold'); skicka(); }, get el() { return el.current; } }));

  // Ny text utifrån (byte av omgång, ändring från panelen): rita om och behåll markören
  useEffect(() => {
    if (!el.current || value === senast.current) return;
    const m = document.activeElement === el.current ? hamtaMarkor(el.current) : null;
    el.current.innerHTML = tillHtml(value);
    senast.current = value;
    if (m) sattMarkor(el.current, m);
  }, [value]);

  function sparaHistorik(fore) {
    const h = hist.current, nu = Date.now();
    // Samla snabba tangenttryck till ett steg, som i Word
    if (fore != null && (nu - h.tid > 700 || !h.bak.length)) { h.bak.push(fore); if (h.bak.length > 200) h.bak.shift(); }
    h.tid = nu; h.fram = [];
  }
  function visa(t) {
    el.current.innerHTML = tillHtml(t);
    senast.current = t;
    onChange(t);
    const rader = t.split('\n');
    sattMarkor(el.current, { idx: rader.length - 1, pos: rader[rader.length - 1].length });
  }
  function skicka() {
    const t = lasText(el.current);
    if (t !== senast.current) sparaHistorik(senast.current);
    senast.current = t;
    onChange(t);
    onMarkor?.(synligPos(el.current));
    // Rita om en stund efter att man slutat skriva, så att nya hästnamn blir feta
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!el.current) return;
      const m = hamtaMarkor(el.current);
      const nu = lasText(el.current);
      el.current.innerHTML = tillHtml(nu);
      senast.current = nu;
      if (m) sattMarkor(el.current, m);
    }, 900);
  }

  return (
    <div
      ref={el}
      className="rik-text"
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onInput={skicka}
      onKeyUp={() => onMarkor?.(synligPos(el.current))}
      onClick={() => onMarkor?.(synligPos(el.current))}
      onKeyDown={(e) => {
        const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
        if (ctrl && k === 'b') { e.preventDefault(); document.execCommand('bold'); skicka(); return; }
        // Kursiv och understrykning kan inte sparas, så de gör ingenting
        if (ctrl && (k === 'i' || k === 'u')) { e.preventDefault(); return; }
        // Ångra och gör om
        if (ctrl && k === 'z' && !e.shiftKey) {
          e.preventDefault(); const h = hist.current;
          if (h.bak.length) { h.fram.push(lasText(el.current)); visa(h.bak.pop()); h.tid = 0; }
          return;
        }
        if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) {
          e.preventDefault(); const h = hist.current;
          if (h.fram.length) { h.bak.push(lasText(el.current)); visa(h.fram.pop()); h.tid = 0; }
          return;
        }
        // Punktlista som i Word: Enter på en rad som börjar med "- " eller "• " ger samma tecken på nästa rad.
        // Enter på en tom punkt avslutar listan.
        if (e.key === 'Enter' && !e.shiftKey && !ctrl) {
          const m = hamtaMarkor(el.current);
          const rad = m ? (el.current.childNodes[m.idx]?.textContent || '').replace(/\u00a0/g, ' ') : '';
          const p = rad.match(/^(\s*[-–•]\s)/);
          if (p) {
            e.preventDefault();
            if (rad.trim() === p[1].trim()) {
              const rot = el.current; const nod = rot.childNodes[m.idx];
              nod.textContent = ''; nod.appendChild(document.createElement('br'));
              sattMarkor(rot, { idx: m.idx, pos: 0 }); skicka();
            } else {
              document.execCommand('insertParagraph');
              document.execCommand('insertText', false, p[1].replace(/\s$/, '\u00a0'));
              skicka();
            }
            return;
          }
        }
        // Shift+Tab och Shift+Enter: hoppa till slutet av nästa rad utan att dela raden (sista raden: ny rad)
        if ((e.key === 'Tab' || e.key === 'Enter') && e.shiftKey) {
          e.preventDefault();
          const rot = el.current, m = hamtaMarkor(rot);
          const rader = [...rot.childNodes];
          const mal = m ? m.idx + 1 : 0;
          if (mal >= rader.length) {
            if (m) sattMarkor(rot, { idx: m.idx, pos: (rader[m.idx]?.textContent || '').length });
            document.execCommand('insertParagraph');
            skicka();
          } else {
            sattMarkor(rot, { idx: mal, pos: (rader[mal].textContent || '').replace(/\u00a0/g, ' ').length });
            rader[mal].scrollIntoView?.({ block: 'nearest' });
            onMarkor?.(synligPos(rot));
          }
          return;
        }
        onKeyDown?.(e);
      }}
      onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}
      style={style}
    />
  );
});
export default RikText;

// Visar text med **fet** som fet stil, t.ex. i rekar på Omgång och hästkortet
export function FetText({ text }) {
  const delar = String(text || '').split(/(\*\*.+?\*\*)/g);
  return <>{delar.map((d, i) => (/^\*\*.+\*\*$/.test(d) ? <strong key={i}>{d.slice(2, -2)}</strong> : d))}</>;
}
