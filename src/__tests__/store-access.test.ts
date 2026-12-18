// @vitest-environment jsdom
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TRIAL_MS } from '../lib/access';
import { useStoreAccess } from '../lib/use-store-access';

const store = vi.hoisted(() => ({
  access: vi.fn(), restore: vi.fn(), purchase: vi.fn(), prices: vi.fn(),
  addListener: vi.fn(), addEventListener: vi.fn(),
}));
vi.mock('../lib/analytics', () => ({ track: vi.fn(async () => undefined), trackDream: vi.fn(async () => undefined), trackReading: vi.fn(async () => undefined), trackAccessChange: vi.fn(async () => undefined), setAnalyticsContext: vi.fn(), resetAnalytics: vi.fn(async () => undefined) }));
vi.mock('expo', () => ({ requireOptionalNativeModule: () => store }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: store }));

let root: Root;
let screen: ReturnType<typeof useStoreAccess>;
function Probe() {
  const snapshot = useStoreAccess();
  useLayoutEffect(() => { screen = snapshot; }, [snapshot]);
  return null;
}
async function mount() {
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(createElement(Probe)));
}
const price = '34,99 €';
beforeEach(() => {
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { value: true, configurable: true });
  vi.useFakeTimers();
  vi.resetAllMocks();
  store.addListener.mockReturnValue({ remove: vi.fn() });
  store.addEventListener.mockReturnValue({ remove: vi.fn() });
  store.access.mockResolvedValue({});
  store.prices.mockResolvedValue({ price, trial: 'yes' });
  store.purchase.mockResolvedValue('refresh');
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});

describe('accès iOS avec transactions simulées', () => {
  it('ne lance aucun achat sans action et attend le choix après 72 heures', async () => {
    await mount();
    expect(screen.state).toBe('eligible');
    expect(screen.price).toBe(price);
    expect(store.purchase).not.toHaveBeenCalled();
    store.access.mockResolvedValue({ trial: String(Date.now()) });
    await act(async () => screen.run('trial', price));
    expect(screen.state).toBe('active');
    expect(store.purchase).toHaveBeenCalledWith('trial', price);
    await act(async () => vi.advanceTimersByTimeAsync(TRIAL_MS - 1));
    expect(screen.unlocked).toBe(true);
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(screen.state).toBe('expired');
    expect(screen.unlocked).toBe(false);
    expect(store.purchase).toHaveBeenCalledTimes(1);
    store.access.mockResolvedValue({ owned: 'yes' });
    await act(async () => screen.run('full', price));
    expect(store.purchase).toHaveBeenLastCalledWith('full', price);
    expect(screen.state).toBe('owned');
  });
  it('donne accès aux anciens acheteurs sans charger les prix', async () => {
    store.access.mockResolvedValue({ owned: 'yes' });
    await mount();
    expect(screen.unlocked).toBe(true);
    expect(store.prices).not.toHaveBeenCalled();
    expect(store.purchase).not.toHaveBeenCalled();
  });
  it('restaure un achat après un échec de vérification', async () => {
    store.access.mockRejectedValue(new Error('offline'));
    await mount();
    expect(screen.state).toBe('unknown');
    expect(screen.price).toBeUndefined();
    store.restore.mockResolvedValue({ owned: 'yes' });
    await act(async () => screen.run('restore'));
    expect(screen.unlocked).toBe(true);
    expect(store.purchase).not.toHaveBeenCalled();
  });
  it('une restauration ne prolonge jamais un essai terminé', async () => {
    await mount();
    store.restore.mockResolvedValue({ trial: String(Date.now() - TRIAL_MS) });
    await act(async () => screen.run('restore'));
    expect(screen.state).toBe('expired');
    expect(store.purchase).not.toHaveBeenCalled();
  });
  it('respecte une annulation et ignore un double appui', async () => {
    store.purchase.mockResolvedValue('cancelled');
    await mount();
    await act(async () => { await Promise.all([screen.run('trial', price), screen.run('trial', price)]); });
    expect(screen.state).toBe('eligible');
    expect(store.purchase).toHaveBeenCalledTimes(1);
    expect(screen.busy).toBe(false);
  });
  it('attend une validation différée et relit le reçu', async () => {
    store.purchase.mockResolvedValue('pending');
    await mount();
    await act(async () => screen.run('trial', price));
    expect(screen.message).toBe('pending');
    expect(screen.unlocked).toBe(false);
    store.access.mockResolvedValue({ trial: String(Date.now()) });
    await act(async () => { store.addListener.mock.calls[0][1](); });
    expect(screen.state).toBe('active');
  });
  it('retire le bouton d’essai si le tarif gratuit est indisponible', async () => {
    store.prices.mockResolvedValue({ price, trial: 'no' });
    await mount();
    expect(screen.free).toBe(false);
    expect(screen.message).toBe('unavailable');
    expect(store.purchase).not.toHaveBeenCalled();
  });
  it('revérifie à la réouverture après expiration en arrière-plan', async () => {
    store.access.mockResolvedValue({ trial: String(Date.now()) });
    await mount();
    vi.setSystemTime(Date.now() + TRIAL_MS + 100);
    await act(async () => { store.addEventListener.mock.calls[0][1]('active'); });
    expect(screen.state).toBe('expired');
    expect(store.purchase).not.toHaveBeenCalled();
  });
});
