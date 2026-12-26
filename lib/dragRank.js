'use client';
import { useLayoutEffect, useRef, useState } from 'react';

// Dra och släpp i rankningslistan, med mus och finger.
// Rader: data-rad={nr} data-grupp={A|B|C|ej}. Grupper: data-zon={A|B|C|ej}. Greppet: data-grepp.
// onSlapp(nr, grupp|null, foreNr|null): placera hästen i gruppen före foreNr (null = sist).
export function useDragRank({ rot, onSlapp, nyckel }) {
  const [dras, setDras] = useState(null);
  const [mal, setMal] = useState(null); // { zon, foreNr, y } – var hästen hamnar
  const [flyttad, setFlyttad] = useState(null);
  const ghost = useRef(null);
  const forra = useRef(new Map());

  // Mjuk förflyttning: raderna glider till sina nya platser
  useLayoutEffect(() => {
    const el = rot.current;
    if (!el) return;
    const nya = new Map();
    el.querySelectorAll('[data-rad]').forEach((r) => nya.set(r.dataset.rad, r.getBoundingClientRect().top));
    nya.forEach((top, nr) => {
      const gammal = forra.current.get(nr);
      if (gammal == null || Math.abs(gammal - top) < 2) return;
      const r = el.querySelector(`[data-rad="${nr}"]`);
      r.style.transition = 'none';
      r.style.transform = `translateY(${gammal - top}px)`;
      requestAnimationFrame(() => { r.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1)'; r.style.transform = ''; });
    });
    forra.current = nya;
  }, [nyckel]);

  function hittaMal(x, y) {
    const el = rot.current;
    const under = document.elementFromPoint(x, y);
    const zon = under?.closest?.('[data-zon]');
    if (!zon || !el.contains(zon)) return null;
    const rader = [...zon.querySelectorAll('[data-rad]')].filter((r) => r.dataset.rad !== String(dras?.nr ?? ''));
    const zr = el.getBoundingClientRect();
    for (const r of rader) {
      const b = r.getBoundingClientRect();
      if (y < b.top + b.height / 2) return { zon: zon.dataset.zon, foreNr: Number(r.dataset.rad), y: b.top - zr.top + el.scrollTop };
    }
    const sist = rader[rader.length - 1];
    const b = sist ? sist.getBoundingClientRect() : zon.getBoundingClientRect();
    return { zon: zon.dataset.zon, foreNr: null, y: (sist ? b.bottom : b.top + 30) - zr.top + el.scrollTop };
  }

  function start(e, nr) {
    if (e.button && e.button !== 0) return;
    const rad = e.currentTarget.closest('[data-rad]');
    if (!rad) return;
    e.preventDefault();
    const b = rad.getBoundingClientRect();
    const g = rad.cloneNode(true);
    Object.assign(g.style, { position: 'fixed', left: b.left + 28 + 'px', top: b.top + 'px', width: b.width - 40 + 'px', zIndex: 1000, pointerEvents: 'none',
      background: '#fff', boxShadow: '0 12px 30px rgba(22,53,42,.25)', borderRadius: '10px', transform: 'scale(1.02)', transition: 'transform .12s', opacity: 0.97 });
    g.classList.add('rank-ghost');
    document.body.appendChild(g);
    ghost.current = { el: g, dy: e.clientY - b.top };
    setDras({ nr });
    const flytta = (ev) => {
      ghost.current.el.style.top = ev.clientY - ghost.current.dy + 'px';
      ghost.current.el.style.transform = 'scale(1.02) rotate(-0.6deg)';
      setMal(hittaMal(ev.clientX, ev.clientY));
      // Rulla när man drar nära kanten
      const pr = rot.current.getBoundingClientRect();
      if (rot.current.scrollHeight > rot.current.clientHeight) {
        if (ev.clientY < pr.top + 50) rot.current.scrollTop -= 12; else if (ev.clientY > pr.bottom - 50) rot.current.scrollTop += 12;
      } else if (ev.clientY < 70) window.scrollBy(0, -12); else if (ev.clientY > window.innerHeight - 50) window.scrollBy(0, 12);
    };
    const slut = (ev) => {
      window.removeEventListener('pointermove', flytta);
      window.removeEventListener('pointerup', slut);
      window.removeEventListener('pointercancel', slut);
      const m = hittaMal(ev.clientX, ev.clientY);
      ghost.current?.el.remove(); ghost.current = null;
      setDras(null); setMal(null);
      if (m && !(m.foreNr === nr)) { onSlapp(nr, m.zon === 'ej' ? null : m.zon, m.foreNr); blinka(nr); }
    };
    window.addEventListener('pointermove', flytta);
    window.addEventListener('pointerup', slut);
    window.addEventListener('pointercancel', slut);
  }

  function blinka(nr) { setFlyttad(nr); setTimeout(() => setFlyttad((x) => (x === nr ? null : x)), 700); }

  return { dras, mal, flyttad, blinka, grepp: (nr) => ({ onPointerDown: (e) => start(e, nr), 'data-grepp': true, style: { touchAction: 'none' } }) };
}
