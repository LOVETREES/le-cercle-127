import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, unknown>());
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.0.14', extra: { posthogKey: 'phc_test' } } } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'uuid-1' }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { addEventListener: () => ({ remove() {} }) } }));
vi.mock('../lib/storage', () => ({
  KEYS: { analytics: 'a', analyticsQueue: 'q' },
  local: {
    getJson: async (k: string, d: unknown) => (store.has(k) ? store.get(k) : d),
    setJson: async (k: string, v: unknown) => { store.set(k, JSON.parse(JSON.stringify(v))); },
    remove: async (ks: string[]) => { ks.forEach((k) => store.delete(k)); },
  },
}));

describe('envoi des statistiques anonymes', () => {
  beforeEach(() => { store.clear(); vi.resetModules(); (globalThis as { __DEV__?: boolean }).__DEV__ = false; });

  it('envoie un lot anonyme vers PostHog UE, une ouverture par jour', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const a = await import('../lib/analytics');
    await a.trackDailyOpen('direct');
    await a.trackDailyOpen('direct');
    await a.trackDream('short');
    await a.flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, { body: string }];
    expect(url).toBe('https://eu.i.posthog.com/batch/');
    const body = JSON.parse(init.body);
    expect(body.batch.map((e: { event: string }) => e.event)).toEqual(['app.opened', 'dream.recorded']);
    expect(body.batch[0].properties).toMatchObject({ distinct_id: 'uuid-1', $process_person_profile: false, is_first_open: true, platform: 'ios', app_version: '1.0.14' });
    expect(body.batch[1].properties).toMatchObject({ is_first: true, length_bucket: 'short' });
  });

  it('n’envoie rien après refus ni en démonstration', async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const a = await import('../lib/analytics');
    await a.setAnalyticsOptOut(true);
    await a.track('trial.started', {});
    await a.setAnalyticsOptOut(false);
    a.setAnalyticsContext({ demo: true });
    await a.track('trial.started', {});
    await a.flush();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
