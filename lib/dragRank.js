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
  // ghost: hästen som följer pekaren medan man drar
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

  // Dra var som helst på hästen. Med mus börjar det när man rör sig några pixlar,
  // med finger när man håller kvar en kort stund (annars rullar sidan som vanligt).
  function start(e, nr) {
    if (e.button && e.button !== 0) return;
    if (e.target.closest('input,button,select,textarea,[data-ingen-drag]')) return;
    const rad = e.currentTarget.closest('[data-rad]') || e.currentTarget;
    const finger = e.pointerType === 'touch' || e.pointerType === 'pen';
    const x0 = e.clientX, y0 = e.clientY;
    let aktiv = false, timer = null, senast = { x: x0, y: y0 };

    const borja = () => {
      if (aktiv) return;
      aktiv = true;
      const b = rad.getBoundingClientRect();
      const g = rad.cloneNode(true);
      Object.assign(g.style, { position: 'fixed', left: b.left + 28 + 'px', top: b.top + 'px', width: b.width - 40 + 'px', zIndex: 1000, pointerEvents: 'none',
        background: '#fff', boxShadow: '0 12px 30px rgba(22,53,42,.25)', borderRadius: '10px', transform: 'scale(1.02) rotate(-0.6deg)', opacity: 0.97 });
      g.classList.add('rank-ghost');
      document.body.appendChild(g);
      ghost.current = { el: g, dy: y0 - b.top };
      setDras({ nr });
      if (finger && navigator.vibrate) navigator.vibrate(12);
      flyttaTill(senast.x, senast.y);
    };
    const flyttaTill = (x, y) => {
      if (!ghost.current) return;
      ghost.current.el.style.top = y - ghost.current.dy + 'px';
      setMal(hittaMal(x, y));
      const r = rot.current, pr = r.getBoundingClientRect();
      if (r.scrollHeight > r.clientHeight) { if (y < pr.top + 50) r.scrollTop -= 12; else if (y > pr.bottom - 50) r.scrollTop += 12; }
      else if (y < 70) window.scrollBy(0, -12); else if (y > window.innerHeight - 50) window.scrollBy(0, 12);
    };
    const flytta = (ev) => {
      senast = { x: ev.clientX, y: ev.clientY };
      if (!aktiv) {
        const d = Math.hypot(ev.clientX - x0, ev.clientY - y0);
        if (finger) { if (d > 8) avbryt(); return; }
        if (d > 4) borja(); else return;
      }
      flyttaTill(ev.clientX, ev.clientY);
    };
    const touchFlytta = (ev) => {
      if (!aktiv) return;
      ev.preventDefault(); // sidan ska inte rulla medan man drar
      const t = ev.touches[0]; senast = { x: t.clientX, y: t.clientY }; flyttaTill(t.clientX, t.clientY);
    };
    const stada = () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', flytta);
      window.removeEventListener('pointerup', slut);
      window.removeEventListener('pointercancel', avbrytEllerSlapp);
      window.removeEventListener('touchmove', touchFlytta);
      window.removeEventListener('touchend', slut);
    };
    const avbryt = () => { stada(); };
    const slapp = () => {
      const m = hittaMal(senast.x, senast.y);
      ghost.current?.el.remove(); ghost.current = null;
      setDras(null); setMal(null);
      if (m && m.foreNr !== nr) { onSlapp(nr, m.zon === 'ej' ? null : m.zon, m.foreNr); blinka(nr); }
    };
    function slut(ev) {
      if (ev?.clientX != null) senast = { x: ev.clientX, y: ev.clientY };
      stada();
      if (aktiv) {
        slapp();
        // Klicket som kommer efter en dragning ska inte öppna länken på hästnamnet
        const stopp = (c) => { c.preventDefault(); c.stopPropagation(); };
        window.addEventListener('click', stopp, { capture: true, once: true });
        setTimeout(() => window.removeEventListener('click', stopp, { capture: true }), 300);
      }
    }
    // Webbläsaren kan avbryta pekhändelserna när fingret rör sig; då tar touch-händelserna över
    function avbrytEllerSlapp() { if (!aktiv) stada(); }

    window.addEventListener('pointermove', flytta);
    window.addEventListener('pointerup', slut);
    window.addEventListener('pointercancel', avbrytEllerSlapp);
    if (finger) {
      window.addEventListener('touchmove', touchFlytta, { passive: false });
      window.addEventListener('touchend', slut);
      timer = setTimeout(borja, 220);
    }
  }

  function blinka(nr) { setFlyttad(nr); setTimeout(() => setFlyttad((x) => (x === nr ? null : x)), 700); }

  return { dras, mal, flyttad, blinka, rad: (nr) => ({ onPointerDown: (e) => start(e, nr) }) };
}
