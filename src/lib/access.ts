export const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;

export type Receipt = { owned?: 'yes'; trial?: string };
export type AccessState = 'checking' | 'unknown' | 'owned' | 'eligible' | 'active' | 'expired';

// StoreKit fournit la date d'achat d'origine, également après restauration.
export function accessState(receipt: Receipt | null, now: number): AccessState {
  if (!receipt) return 'unknown';
  if (receipt.owned === 'yes') return 'owned';
  if (receipt.trial === undefined) return 'eligible';
  const start = Number(receipt.trial);
  if (!Number.isFinite(start) || start <= 0 || start > now + 60_000) return 'unknown';
  return now < start + TRIAL_MS ? 'active' : 'expired';
}
