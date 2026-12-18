// Cercle Premium : abonnements App Store et Google Play, via RevenueCat.
import { router } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { INTRO_ELIGIBILITY_STATUS, type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

import { FEATURES } from './features';
import {
  canUse, hasPremium, orderPlans, PREMIUM_ENTITLEMENT, PREMIUM_PRODUCTS, trialDays,
  type Plan, type PremiumFeature, type PremiumPlanId,
} from './premium-logic';
import { ensureRevenueCat, Purchases, revenuecatKey } from './revenuecat';
import { KEYS, local } from './storage';
import { currentOwner } from './palm';
import { track } from './analytics';

/** Les abonnements sont-ils proposés sur cet appareil ? */
export function subscriptionsEnabled(): boolean {
  return FEATURES.subscriptions && Platform.OS !== 'web' && !!revenuecatKey();
}

export type Offer = Plan & { pkg: PurchasesPackage };
type Message = 'pending' | 'failed' | 'empty' | 'unavailable' | 'thanks' | null;

const isActive = (info: CustomerInfo | null) => !!info?.entitlements.active[PREMIUM_ENTITLEMENT];

async function loadOffers(): Promise<Offer[]> {
  const offerings = await Purchases.getOfferings();
  const pkgs = offerings.current?.availablePackages ?? [];
  const ids = pkgs.map((p) => p.product.identifier);
  // Sur iPhone, l'essai n'est offert qu'une fois par compte Apple : la boutique le dit.
  const eligible = Platform.OS === 'ios'
    ? await Purchases.checkTrialOrIntroductoryPriceEligibility(ids).catch(() => ({}) as Record<string, { status: INTRO_ELIGIBILITY_STATUS }>)
    : null;
  const offers: Offer[] = [];
  for (const pkg of pkgs) {
    // Google ajoute « :forfait » à l'identifiant d'un abonnement.
    const id = pkg.product.identifier.split(':')[0] as PremiumPlanId;
    if (id !== PREMIUM_PRODUCTS.monthly && id !== PREMIUM_PRODUCTS.annual) continue;
    const intro = pkg.product.introPrice;
    const free = trialDays(intro?.periodUnit, intro?.periodNumberOfUnits, intro?.price);
    const ok = !eligible || eligible[pkg.product.identifier]?.status !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE;
    offers.push({ id, price: pkg.product.priceString, trialDays: ok ? free : 0, pkg });
  }
  return orderPlans(offers) as Offer[];
}

/** Lectures immédiates d'Oni déjà faites sans abonnement (sur ce téléphone, pour ce compte). */
const readingsKey = (owner = currentOwner()) => `${KEYS.oniFreeReadings}:${owner}`;
export async function freeReadingsUsed(): Promise<number> {
  const n = await local.getJson<number>(readingsKey(), 0);
  return typeof n === 'number' && n > 0 ? n : 0;
}
export async function countFreeReading(): Promise<number> {
  const n = (await freeReadingsUsed()) + 1;
  await local.setJson(readingsKey(), n);
  return n;
}

/**
 * État Premium de la personne. `legacy` vient de l'accès iPhone de la 1.0.13
 * (achat unique ou premières installations : conservé à vie ; essai de 72 h en cours).
 */
export function usePremium(userId: string | null | undefined, legacy: 'owned' | 'active' | 'none') {
  const enabled = subscriptionsEnabled();
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [ready, setReady] = useState(!enabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [used, setUsed] = useState(0);
  const was = useRef(false);

  const refreshUsed = useCallback(async () => { setUsed(await freeReadingsUsed()); }, []);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const listener = (next: CustomerInfo) => { if (alive) setInfo(next); };
    (async () => {
      try {
        await ensureRevenueCat(userId ?? null);
        Purchases.addCustomerInfoUpdateListener(listener);
        const next = await Purchases.getCustomerInfo();
        if (alive) setInfo(next);
      } catch {
        /* hors ligne : on garde l'état précédent */
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => { alive = false; Purchases.removeCustomerInfoUpdateListener(listener); };
  }, [enabled, userId]);

  useEffect(() => {
    let alive = true;
    freeReadingsUsed().then((n) => { if (alive) setUsed(n); }, () => undefined);
    return () => { alive = false; };
  }, [userId]);

  const premium = enabled ? hasPremium({ entitlement: isActive(info), legacy }) : true;

  useEffect(() => {
    if (premium && !was.current && info && isActive(info)) void track('premium.active', {});
    was.current = premium;
  }, [premium, info]);

  const loadPlans = useCallback(async () => {
    if (!enabled) return;
    setMessage(null);
    try {
      await ensureRevenueCat(userId ?? null);
      const next = await loadOffers();
      setOffers(next);
      if (!next.length) setMessage('unavailable');
    } catch {
      setMessage('unavailable');
    }
  }, [enabled, userId]);

  const buy = useCallback(async (offer: Offer) => {
    setBusy(true);
    setMessage(null);
    try {
      await ensureRevenueCat(userId ?? null);
      const r = await Purchases.purchasePackage(offer.pkg);
      setInfo(r.customerInfo);
      if (isActive(r.customerInfo)) {
        setMessage('thanks');
        void track('premium.subscribed', { plan: offer.id, trial: offer.trialDays > 0 });
      } else {
        setMessage('pending');
      }
    } catch (e) {
      const err = e as { userCancelled?: boolean; code?: string };
      if (err?.userCancelled) return;
      setMessage(String(err?.code ?? '').includes('PENDING') ? 'pending' : 'failed');
    } finally {
      setBusy(false);
    }
  }, [userId]);

  const restore = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      await ensureRevenueCat(userId ?? null);
      const next = await Purchases.restorePurchases();
      setInfo(next);
      setMessage(isActive(next) ? 'thanks' : 'empty');
    } catch {
      setMessage('failed');
    } finally {
      setBusy(false);
    }
  }, [userId]);

  const can = useCallback((feature: PremiumFeature) => canUse(feature, premium, used), [premium, used]);

  return { enabled, ready, premium, offers, busy, message, used, can, loadPlans, buy, restore, refreshUsed };
}

export type PremiumApi = ReturnType<typeof usePremium>;
export const PremiumContext = createContext<PremiumApi | null>(null);

/** Hors du fournisseur (tests, écrans isolés) : tout reste ouvert, comme avant les abonnements. */
const OPEN: PremiumApi = {
  enabled: false, ready: true, premium: true, offers: [], busy: false, message: null, used: 0,
  can: () => true, loadPlans: async () => undefined, buy: async () => undefined,
  restore: async () => undefined, refreshUsed: async () => undefined,
};
export function usePremiumAccess(): PremiumApi {
  return useContext(PremiumContext) ?? OPEN;
}

/**
 * Écran réservé au Cercle Premium : sans abonnement, la personne arrive sur l'offre
 * (et revient à l'écran précédent en la fermant). Renvoie vrai quand l'écran peut s'afficher.
 */
export function usePremiumGate(feature: PremiumFeature): boolean {
  const p = usePremiumAccess();
  const allowed = !p.enabled || (p.ready && p.can(feature));
  const blocked = p.enabled && p.ready && !p.can(feature);
  useEffect(() => {
    if (blocked) router.replace({ pathname: '/premium', params: { depuis: feature } });
  }, [blocked, feature]);
  return allowed;
}
