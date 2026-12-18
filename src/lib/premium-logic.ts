// Cercle Premium : règles pures (sans le SDK d'achat), testées à part.
// Mêmes identifiants sur l'App Store, Google Play et RevenueCat.

export const PREMIUM_PRODUCTS = { monthly: 'premium_mensuel', annual: 'premium_annuel' } as const;
export type PremiumPlanId = (typeof PREMIUM_PRODUCTS)[keyof typeof PREMIUM_PRODUCTS];

/** Droit RevenueCat accordé par les deux abonnements. */
export const PREMIUM_ENTITLEMENT = 'premium';

/** Lectures immédiates d'Oni offertes pour découvrir, sans abonnement. */
export const FREE_ONI_READINGS = 3;

/** Ce que l'abonnement ouvre (le journal, le Grimoire et l'Oracle restent libres). */
export type PremiumFeature = 'oni' | 'terra' | 'soeurs';

export type Plan = {
  id: PremiumPlanId;
  price: string;
  /** Essai gratuit proposé à cette personne (jours), sinon 0. */
  trialDays: number;
};

/** Durée d'un essai gratuit en jours, à partir de la période renvoyée par la boutique. */
export function trialDays(unit: string | undefined, count: number | undefined, price: number | undefined): number {
  if (price !== 0 || !count || count <= 0) return 0;
  switch ((unit ?? '').toUpperCase()) {
    case 'DAY': return count;
    case 'WEEK': return count * 7;
    case 'MONTH': return count * 30;
    default: return 0;
  }
}

/** L'annuel d'abord (mis en avant), puis le mensuel ; les produits inconnus sont ignorés. */
export function orderPlans(plans: Plan[]): Plan[] {
  const rank = (p: Plan) => (p.id === PREMIUM_PRODUCTS.annual ? 0 : 1);
  return plans.filter((p) => p.id === PREMIUM_PRODUCTS.annual || p.id === PREMIUM_PRODUCTS.monthly).sort((a, b) => rank(a) - rank(b));
}

/** Économie de l'annuel par rapport à douze mois (en %, arrondie), ou 0 si les prix manquent. */
export function annualSaving(monthly: number | undefined, annual: number | undefined): number {
  if (!monthly || !annual || monthly <= 0 || annual <= 0) return 0;
  const saving = Math.round((1 - annual / (monthly * 12)) * 100);
  return saving > 0 ? saving : 0;
}

/**
 * Accès Premium : abonnement actif, ou ancien accès iPhone conservé à vie
 * (achat unique 1.0.13, premières installations, essai de 72 h encore en cours).
 */
export function hasPremium(input: { entitlement: boolean; legacy: 'owned' | 'active' | 'none' }): boolean {
  return input.entitlement || input.legacy === 'owned' || input.legacy === 'active';
}

/** Une fonction est-elle ouverte ? Oni garde ses lectures de découverte sans abonnement. */
export function canUse(feature: PremiumFeature, premium: boolean, oniReadingsUsed: number): boolean {
  if (premium) return true;
  if (feature === 'oni') return oniReadingsUsed < FREE_ONI_READINGS;
  return false;
}

export function freeReadingsLeft(used: number): number {
  return Math.max(0, FREE_ONI_READINGS - Math.max(0, used));
}
