import { requireOptionalNativeModule } from 'expo';
import { useCallback, useEffect, useRef, useState, createContext } from 'react';
import { AppState, Platform } from 'react-native';

import { accessState, TRIAL_MS, type AccessState, type Receipt } from './access';
import { trackAccessChange } from './analytics';

type Store = {
  addListener(event: 'accessChanged', listener: () => void): { remove(): void };
  access(): Promise<Receipt>;
  restore(): Promise<Receipt>;
  prices(): Promise<{ price: string; trial: 'yes' | 'no' }>;
  purchase(kind: 'trial' | 'full', displayedPrice: string): Promise<'pending' | 'cancelled' | 'refresh'>;
};
const ios = Platform.OS === 'ios';
const store = ios ? requireOptionalNativeModule<Store>('CercleAccess') : null;
type Action = 'check' | 'restore' | 'trial' | 'full';
type Message = 'pending' | 'failed' | 'empty' | 'unavailable' | null;
type Snapshot = { state: AccessState; deadline?: number; price?: string; free?: boolean };
export const AccessContext = createContext<ReturnType<typeof useStoreAccess> | null>(null);

export function useStoreAccess() {
  const [snapshot, setSnapshot] = useState<Snapshot>({ state: ios ? 'checking' : 'owned' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const running = useRef(false);
  const again = useRef(false);
  const lastState = useRef<AccessState>(ios ? 'checking' : 'owned');

  const run = useCallback(async (action: Action, price = '') => {
    if (!ios) return;
    if (running.current) {
      if (action === 'check') again.current = true;
      return;
    }
    running.current = true;
    setBusy(true);
    setMessage(null);
    try {
      if (!store) throw new Error('StoreKit');
      if (action === 'trial' || action === 'full') {
        const result = await store.purchase(action, price);
        if (result === 'pending') { setMessage('pending'); return; }
        if (result === 'cancelled') return;
      }
      do {
        again.current = false;
        const receipt = action === 'restore' ? await store.restore() : await store.access();
        const restored = action === 'restore';
        const done = action;
        action = 'check';
        const state = accessState(receipt, Date.now());
        const trialStart = receipt.trial !== undefined && Number.isFinite(Number(receipt.trial)) ? Number(receipt.trial) : undefined;
        void trackAccessChange(lastState.current, state, trialStart, done);
        lastState.current = state;
        if (state === 'active' || state === 'owned' || state === 'unknown') {
          setSnapshot({ state, deadline: state === 'active' ? Number(receipt.trial) + TRIAL_MS : undefined });
        } else {
          setSnapshot({ state });
          const products = await store.prices();
          setSnapshot({ state, price: products.price, free: products.trial === 'yes' });
          if (state === 'eligible' && products.trial !== 'yes') setMessage('unavailable');
          else if (restored) setMessage('empty');
        }
      } while (again.current);
    } catch {
      setSnapshot({ state: 'unknown' });
      setMessage('failed');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!ios) return;
    const check = () => { void run('check'); };
    const listener = store?.addListener('accessChanged', check);
    const sub = AppState.addEventListener('change', next => { if (next === 'active') check(); });
    check();
    return () => { listener?.remove(); sub.remove(); };
  }, [run]);

  useEffect(() => {
    if (!snapshot.deadline) return;
    const timer = setTimeout(() => { void run('check'); }, Math.max(0, snapshot.deadline - Date.now()));
    return () => clearTimeout(timer);
  }, [snapshot.deadline, run]);

  return { ...snapshot, unlocked: snapshot.state === 'active' || snapshot.state === 'owned', busy, message, run };
}
