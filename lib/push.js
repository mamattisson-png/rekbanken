'use client';
import { supabase } from './supabase';

import { VAPID_PUBLIK } from './pushNyckel';

const tillBytes = (b64) => {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
};
export const stodsPush = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const arIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);
export const fristaende = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);

async function registrering() {
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  return reg;
}

// { minuter } om den här enheten får notiser, annars null
export async function lasNotisLage() {
  if (!stodsPush() || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return null;
  const { data } = await supabase.from('push_prenumeration').select('minuter').eq('endpoint', sub.endpoint).maybeSingle();
  return data ? { minuter: data.minuter } : null;
}

export async function slaPaNotiser(minuter) {
  const svar = await Notification.requestPermission();
  if (svar !== 'granted') throw new Error('Notiser är blockerade för Rekbanken i webbläsaren. Tillåt dem i webbläsarens inställningar för sidan och försök igen.');
  const reg = await registrering();
  const nyPren = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: tillBytes(VAPID_PUBLIK) });
  const spara = (sub) => { const j = sub.toJSON(); return supabase.from('push_prenumeration').upsert({ endpoint: sub.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, minuter }, { onConflict: 'endpoint' }); };
  let sub = (await reg.pushManager.getSubscription()) || (await nyPren());
  let { error } = await spara(sub);
  // Enheten kan redan vara registrerad på ett annat konto (någon annan loggade in här tidigare).
  // Då skapas en ny prenumeration för enheten, så att den kopplas till det här kontot i stället.
  if (error && (error.code === '42501' || /row-level security/i.test(error.message))) {
    await sub.unsubscribe().catch(() => {});
    sub = await nyPren();
    ({ error } = await spara(sub));
  }
  if (error) throw new Error('Notisen kunde inte sparas. Försök igen om en stund.');
}

export async function andraMinuter(minuter) {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) await supabase.from('push_prenumeration').update({ minuter }).eq('endpoint', sub.endpoint);
}

export async function slaAvNotiser() {
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && (await reg.pushManager.getSubscription());
  if (!sub) return;
  await supabase.from('push_prenumeration').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

export async function testNotis() {
  const reg = await registrering();
  await reg.showNotification('🐎 Så här ser en notis ut', { body: 'Romme V5-2 om 60 min\n7 Lystad Loke 8,16 · analysen 17 %, oddset 12 %', icon: '/icon-192.png', data: { url: '/varde' } });
}
