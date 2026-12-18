import { it, expect } from 'vitest';
import { accumulate, comparePlans, difference, selection, shortcuts } from './savingsComparison';
import { buildProfile, demoMonths, simulateLocalScenario } from './twinEngine';

const rows = (values) => values.map((savings, i) => ({ month: 'M' + (i + 1), savings }));
it('starts at zero and accumulates independently, including deficits', () => {
  const data = accumulate(rows([100, 80]), rows([90, 60]));
  expect(data[0]).toEqual({ month: 'Start', current: 0, alternative: 0, delta: 0 });
  expect(data.at(-1)).toEqual({ month: 'M2', current: 180, alternative: 150, delta: -30 });
  expect(difference(-30, true)).toBe('₹30 less saved');
  expect(difference(20, true)).toBe('₹20 more saved');
  expect(difference(0)).toBe('No change');
  expect(accumulate(rows([-100]), rows([-80])).at(-1)).toMatchObject({
    current: -100,
    alternative: -80,
    delta: 20,
  });
});
it('rejects missing, out of sequence and non-finite observations', () => {
  for (const bad of [[], rows([NaN]), rows([Infinity]), [{ month: 'M2', savings: 100 }], [null]])
    expect(accumulate(rows([100]), bad)).toBeNull();
  expect(accumulate(rows([1]), rows([2]), 2)).toBeNull();
  expect(difference(null)).toBe('Unavailable');
});
it('uses the current engine for the June car comparison', () => {
  const results = comparePlans(buildProfile(demoMonths), demoMonths, selection(new URLSearchParams()));
  const { current, alternative, delta } = results.vehicle.rows.at(-1);
  expect([current, alternative, delta].map(Math.round)).toEqual([481822, 407795, -74027]);
});
it.each([6, 12, 24])('matches all shortcuts over %i months', (horizon) => {
  const profile = buildProfile(demoMonths);
  const results = comparePlans(profile, demoMonths, { scenario: 'home', horizon, model: 'prophet' });
  for (const { id } of shortcuts) {
    const sum = (key) =>
      simulateLocalScenario(profile, demoMonths, key, 'prophet', horizon).reduce((n, r) => n + r.savings, 0);
    expect(results[id].rows).toHaveLength(horizon + 1);
    expect(results[id].rows.at(-1).delta).toBeCloseTo(sum(id) - sum('baseline'), 2);
  }
});
it('validates links and preserves a genuine zero even after a higher income', () => {
  expect(selection(new URLSearchParams('scenario=constructor&horizon=-1&model=x'))).toEqual({
    scenario: 'vehicle',
    horizon: 12,
    model: 'xgboost',
  });
  const records = [demoMonths[0], { month: '2025-01', activeIncome: 0, passiveIncome: 0, moneySpent: 0 }];
  const profile = buildProfile(records);
  expect(simulateLocalScenario(profile, records)[0]).toMatchObject({ income: 0, expense: 0, savings: 0 });
});
