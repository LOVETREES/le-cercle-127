import { describe, it, expect } from 'vitest';
import { accessState, TRIAL_MS } from '../lib/access';

const start = Date.UTC(2026, 11, 17, 15, 30);
const trial = { trial: String(start) };
describe('accès iOS du Cercle', () => {
  it('ne démarre rien au téléchargement', () => {
    expect(accessState({}, start)).toBe('eligible');
  });
  it('réserve exactement 72 heures à partir du premier achat gratuit', () => {
    expect(TRIAL_MS).toBe(259200000);
    expect(accessState(trial, start)).toBe('active');
    expect(accessState(trial, start + TRIAL_MS - 1)).toBe('active');
    expect(accessState(trial, start + TRIAL_MS)).toBe('expired');
    expect(accessState({ ...trial }, start + 2 * TRIAL_MS)).toBe('expired');
  });
  it('priorise le droit complet des anciens et nouveaux acheteurs', () => {
    expect(accessState({ owned: 'yes', ...trial }, start + 2 * TRIAL_MS)).toBe('owned');
  });
  it('ne propose pas de repayer en cas de vérification incertaine', () => {
    expect(accessState(null, start)).toBe('unknown');
    expect(accessState({ trial: '' }, start)).toBe('unknown');
    expect(accessState({ trial: 'invalid' }, start)).toBe('unknown');
    expect(accessState(trial, start - 300000)).toBe('unknown');
  });
});
