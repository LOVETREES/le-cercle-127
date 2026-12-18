import { describe, expect, it } from 'vitest';

import { annualSaving, canUse, freeReadingsLeft, hasPremium, orderPlans, trialDays, type Plan } from '../lib/premium-logic';

describe('Cercle Premium', () => {
  it('calcule la durée de l’essai gratuit', () => {
    expect(trialDays('WEEK', 1, 0)).toBe(7);
    expect(trialDays('DAY', 3, 0)).toBe(3);
    expect(trialDays('WEEK', 1, 0.99)).toBe(0);
    expect(trialDays(undefined, undefined, undefined)).toBe(0);
  });

  it('met l’annuel en premier et ignore les produits inconnus', () => {
    const plans: Plan[] = [
      { id: 'premium_mensuel', price: '4,99 €', trialDays: 0 },
      { id: 'autre' as Plan['id'], price: '1 €', trialDays: 0 },
      { id: 'premium_annuel', price: '39,99 €', trialDays: 7 },
    ];
    expect(orderPlans(plans).map((p) => p.id)).toEqual(['premium_annuel', 'premium_mensuel']);
  });

  it('affiche l’économie de l’annuel', () => {
    expect(annualSaving(4.99, 39.99)).toBe(33);
    expect(annualSaving(undefined, 39.99)).toBe(0);
    expect(annualSaving(4.99, 70)).toBe(0);
  });

  it('garde l’accès de la 1.0.13 et ouvre les abonnés', () => {
    expect(hasPremium({ entitlement: false, legacy: 'owned' })).toBe(true);
    expect(hasPremium({ entitlement: false, legacy: 'active' })).toBe(true);
    expect(hasPremium({ entitlement: true, legacy: 'none' })).toBe(true);
    expect(hasPremium({ entitlement: false, legacy: 'none' })).toBe(false);
  });

  it('offre trois lectures d’Oni, puis réserve Oni, Terra et les Sœurs', () => {
    expect(canUse('oni', false, 0)).toBe(true);
    expect(canUse('oni', false, 2)).toBe(true);
    expect(canUse('oni', false, 3)).toBe(false);
    expect(canUse('terra', false, 0)).toBe(false);
    expect(canUse('soeurs', false, 0)).toBe(false);
    expect(canUse('terra', true, 99)).toBe(true);
    expect(freeReadingsLeft(1)).toBe(2);
    expect(freeReadingsLeft(9)).toBe(0);
  });
});
