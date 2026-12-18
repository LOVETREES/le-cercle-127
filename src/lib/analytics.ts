// Mesure d'audience anonyme (PostHog, hébergement UE), envoyée directement par HTTPS, sans SDK.
// Inactive tant que extra.posthogKey n'est pas renseignée, en développement, en démonstration,
// ou si la personne a coupé « Statistiques anonymes ». Aucun envoi ne bloque l'app.
import * as Crypto from 'expo-crypto';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';

import {
  dayKey, daysSince, needsNewId, toBatchItem,
  type AccessLabel, type AnalyticsState, type EventName, type Events,
} from './analytics-logic';
import { KEYS, local } from './storage';

const extra = (Constants.expoConfig?.extra ?? {}) as { posthogKey?: string; posthogHost?: string };
const KEY = extra.posthogKey;
const HOST = (extra.posthogHost || 'https://eu.i.posthog.com').replace(/\/$/, '');
const MAX_QUEUE = 100;

type Item = ReturnType<typeof toBatchItem>;
let state: AnalyticsState | null = null;
let loading: Promise<AnalyticsState> | null = null;
let queue: Item[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;
const context: { demo: boolean; access_state: AccessLabel; locale: string } = { demo: false, access_state: 'none', locale: 'fr' };

export const analyticsConfigured = (): boolean => Boolean(KEY) && !__DEV__;

async function load(): Promise<AnalyticsState> {
  if (state) return state;
  loading ??= (async () => {
    const now = new Date();
    const saved = await local.getJson<AnalyticsState | null>(KEYS.analytics, null).catch(() => null);
    queue = await local.getJson<Item[]>(KEYS.analyticsQueue, []).catch(() => []);
    let next: AnalyticsState = saved ?? { id: Crypto.randomUUID(), idCreatedAt: now.toISOString(), installAt: now.toISOString(), optOut: false };
    if (needsNewId(next, now)) next = { ...next, id: Crypto.randomUUID(), idCreatedAt: now.toISOString() };
    state = next;
    await save();
    return next;
  })();
  return loading;
}

async function save(): Promise<void> {
  if (state) await local.setJson(KEYS.analytics, state).catch(() => undefined);
}

async function update(patch: Partial<AnalyticsState>): Promise<AnalyticsState> {
  const s = await load();
  state = { ...s, ...patch };
  await save();
  return state;
}

function active(s: AnalyticsState): boolean {
  return analyticsConfigured() && !s.optOut && !context.demo;
}

/** Contexte joint à chaque événement (aucune donnée personnelle). */
export function setAnalyticsContext(patch: Partial<typeof context>): void {
  Object.assign(context, patch);
}

export async function track<E extends EventName>(event: E, props: Events[E]): Promise<void> {
  try {
    const s = await load();
    if (!active(s)) return;
    const now = new Date();
    queue.push(toBatchItem(event, props as Record<string, unknown>, {
      platform: Platform.OS,
      app_version: Constants.expoConfig?.version ?? 'inconnue',
      locale: context.locale,
      access_state: context.access_state,
      days_since_install: daysSince(s.installAt, now),
    }, s.id, now));
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    await local.setJson(KEYS.analyticsQueue, queue).catch(() => undefined);
    schedule(queue.length >= 20 ? 0 : 4000);
  } catch {
    // La mesure ne doit jamais gêner l'app.
  }
}

function schedule(delay: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void flush(); }, delay);
}

export async function flush(): Promise<void> {
  if (sending || !queue.length || !KEY) return;
  sending = true;
  const batch = queue.slice(0, 50);
  try {
    const res = await fetch(`${HOST}/batch/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: KEY, batch }),
    });
    // Erreur 4xx : lot refusé définitivement, on ne le renvoie pas en boucle.
    if (res.ok || (res.status >= 400 && res.status < 500)) {
      queue = queue.slice(batch.length);
      await local.setJson(KEYS.analyticsQueue, queue).catch(() => undefined);
    }
  } catch {
    // Hors ligne : on réessaiera au prochain événement ou au prochain passage en arrière-plan.
  } finally {
    sending = false;
  }
  if (queue.length && batch.length === 50) schedule(1000);
}

AppState.addEventListener('change', (s) => { if (s === 'background') void flush(); });

/** « app.opened » au plus une fois par jour local. */
export async function trackDailyOpen(source: Events['app.opened']['source'] = 'direct'): Promise<void> {
  const s = await load().catch(() => null);
  if (!s) return;
  const today = dayKey(new Date());
  if (s.lastOpenDay === today) return;
  await update({ lastOpenDay: today });
  await track('app.opened', { is_first_open: !s.lastOpenDay, source });
}

export async function trackDream(lengthBucketValue: Events['dream.recorded']['length_bucket']): Promise<void> {
  const s = await load().catch(() => null);
  if (!s) return;
  const trialCount = s.trialStartAt ? (s.dreamsDuringTrial ?? 0) + 1 : s.dreamsDuringTrial;
  await update({ firstDreamDone: true, dreamsDuringTrial: trialCount });
  await track('dream.recorded', { is_first: !s.firstDreamDone, length_bucket: lengthBucketValue });
}

export async function trackReading(outcome: Events['dream_reading.received']['outcome']): Promise<void> {
  const s = await load().catch(() => null);
  if (!s) return;
  if (outcome === 'read' || outcome === 'support') await update({ firstReadingDone: true });
  await track('dream_reading.received', { is_first: !s.firstReadingDone && (outcome === 'read' || outcome === 'support'), outcome });
}

/** Suit les changements d'accès App Store (essai, achat, fin d'essai). */
export async function trackAccessChange(
  previous: string, next: string, trialStart: number | undefined, action: 'check' | 'restore' | 'trial' | 'full',
): Promise<void> {
  const s = await load().catch(() => null);
  if (!s) return;
  if (trialStart && s.trialStartAt !== trialStart) await update({ trialStartAt: trialStart });
  if (action === 'trial' && next === 'active') await track('trial.started', {});
  if (action === 'full' && next === 'owned') {
    const start = trialStart ?? s.trialStartAt;
    await track('access.purchased', {
      product: 'lifetime',
      ...(start ? { hours_since_trial_start: Math.max(0, Math.round((Date.now() - start) / 3_600_000)) } : {}),
    });
  }
  if (action === 'restore') {
    await track('access.restored', { outcome: next === 'owned' ? 'owned' : next === 'active' ? 'trial' : 'empty' });
  }
  if (next === 'expired' && previous !== 'expired' && !s.trialExpiredSent) {
    await update({ trialExpiredSent: true });
    await track('trial.expired', { dreams_during_trial: s.dreamsDuringTrial ?? 0 });
  }
}

export async function analyticsOptedOut(): Promise<boolean> {
  return (await load()).optOut;
}

/** Interrupteur « Statistiques anonymes ». Le refus vide aussi la file d'attente. */
export async function setAnalyticsOptOut(optOut: boolean): Promise<void> {
  await update({ optOut });
  if (optOut) {
    queue = [];
    await local.remove([KEYS.analyticsQueue]).catch(() => undefined);
  }
}

/** Efface l'identifiant et la file (« Effacer les données de cet appareil »). */
export async function resetAnalytics(): Promise<void> {
  const optOut = state?.optOut ?? false;
  state = null;
  loading = null;
  queue = [];
  await local.remove([KEYS.analytics, KEYS.analyticsQueue]).catch(() => undefined);
  if (optOut) await update({ optOut });
}
