// Mesure d'audience anonyme : règles pures (sans réseau ni stockage), testées à part.
// Plan de référence : .telemetry/tracking-plan.yaml. Jamais de texte, d'émotion, d'âge ni d'e-mail.

export type SisterSlug = 'oni' | 'astria' | 'terra' | 'alka' | 'naia' | 'ignis' | 'irma';
export type AccessLabel = 'trial' | 'owned' | 'expired' | 'none';

export type Events = {
  'app.opened': { is_first_open: boolean; source: 'direct' | 'morning_reminder' };
  'onboarding.completed': { outcome: 'completed_to_dream' | 'completed_to_app' | 'skipped'; last_step: number; topics_count: number };
  'dream.recorded': { is_first: boolean; length_bucket: 'short' | 'medium' | 'long' };
  'dream_reading.received': { is_first: boolean; outcome: 'read' | 'support' | 'queued' | 'already_requested' };
  'sister.opened': { sister: SisterSlug; mode: 'feature' | 'conversation' };
  'sister_message.sent': { sister: SisterSlug; turn_index: number };
  'ritual.completed': { ritual_type: 'emotion_checkin' | 'palm_reading' | 'oracle_draw' };
  'reminder.updated': { is_enabled: boolean };
  'account.connected': Record<string, never>;
  'paywall.viewed': { reason: 'first_launch' | 'trial_expired' | 'unknown' | 'oni' | 'terra' | 'soeurs' | 'grimoire' | 'menu' };
  'premium.subscribed': { plan: 'premium_mensuel' | 'premium_annuel'; trial: boolean };
  'premium.active': Record<string, never>;
  'trial.started': Record<string, never>;
  'trial.expired': { dreams_during_trial: number };
  'access.purchased': { product: 'lifetime' | 'perle_oni' | 'perle_oni_bienvenue'; hours_since_trial_start?: number };
  'access.restored': { outcome: 'owned' | 'trial' | 'empty' };
};
export type EventName = keyof Events;

/** État local de la mesure : identifiant aléatoire et quelques repères, rien de personnel. */
export type AnalyticsState = {
  id: string;
  idCreatedAt: string;      // renouvellement au plus tard après 13 mois
  installAt: string;        // jamais renouvelé : sert à days_since_install
  optOut: boolean;
  lastOpenDay?: string;     // AAAA-MM-JJ local
  firstDreamDone?: boolean;
  firstReadingDone?: boolean;
  trialStartAt?: number;    // ms, depuis StoreKit
  dreamsDuringTrial?: number;
  trialExpiredSent?: boolean;
};

export const ID_LIFETIME_MS = 395 * 24 * 60 * 60 * 1000; // ≈ 13 mois

export function dayKey(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

export function needsNewId(state: Pick<AnalyticsState, 'idCreatedAt'>, now: Date): boolean {
  const created = Date.parse(state.idCreatedAt);
  return !Number.isFinite(created) || now.getTime() - created >= ID_LIFETIME_MS;
}

export function daysSince(iso: string, now: Date): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((now.getTime() - t) / 86_400_000)) : 0;
}

export function lengthBucket(text: string): Events['dream.recorded']['length_bucket'] {
  const n = text.trim().length;
  return n < 200 ? 'short' : n < 1000 ? 'medium' : 'long';
}

export function accessLabel(state: string, platformIsIos: boolean): AccessLabel {
  if (state === 'active') return 'trial';
  if (state === 'expired') return 'expired';
  // Hors iOS, « owned » est l'accès gratuit par défaut, pas un achat.
  if (state === 'owned') return platformIsIos ? 'owned' : 'none';
  return 'none';
}

const SISTERS: readonly string[] = ['oni', 'astria', 'terra', 'alka', 'naia', 'ignis', 'irma'];
export const isSister = (slug: string | undefined): slug is SisterSlug => !!slug && SISTERS.includes(slug);

/** Format attendu par l'API /batch/ de PostHog ; profils de personne désactivés, géolocalisation coupée. */
export function toBatchItem(
  event: string,
  props: Record<string, unknown>,
  context: Record<string, unknown>,
  distinctId: string,
  at: Date,
) {
  return {
    event,
    timestamp: at.toISOString(),
    properties: { ...context, ...props, distinct_id: distinctId, $process_person_profile: false, $geoip_disable: true, $lib: 'c127-app' },
  };
}
