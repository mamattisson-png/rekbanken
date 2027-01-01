'use client';
import { useEffect, useRef } from 'react';

// Dra åt vänster eller höger för att byta flik. Reagerar bara på tydliga vågräta drag,
// och aldrig i textfält, i rutor som själva skrollar i sidled eller i element märkta data-inget-svep.
export function useSvep(mal, { vanster, hoger, av = false }) {
  const cb = useRef({});
  cb.current = { vanster, hoger };
  useEffect(() => {
    if (av) return;
    // Lyssnar på hela sidan; med en ref räknas bara drag som börjar inne i det elementet (det kan dyka upp senare)
    const el = document;
    let start = null;
    const skrollarISidled = (n) => {
      for (let x = n; x && x !== document.body; x = x.parentElement) {
        if (x.closest?.('input, textarea, select, [contenteditable="true"], [data-inget-svep]')) return true;
        const s = getComputedStyle(x);
        if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && x.scrollWidth > x.clientWidth + 2) return true;
      }
      return false;
    };
    const ner = (e) => {
      const inom = mal === 'dokument' || mal?.current?.contains(e.target);
      if (!inom || e.touches.length !== 1 || skrollarISidled(e.target)) { start = null; return; }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const upp = (e) => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x, dy = t.clientY - start.y, tid = Date.now() - start.t;
      start = null;
      if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy) || tid > 700) return;
      if (dx < 0) cb.current.vanster?.(); else cb.current.hoger?.();
    };
    el.addEventListener('touchstart', ner, { passive: true });
    el.addEventListener('touchend', upp, { passive: true });
    return () => { el.removeEventListener('touchstart', ner); el.removeEventListener('touchend', upp); };
  }, [mal, av]);
}
