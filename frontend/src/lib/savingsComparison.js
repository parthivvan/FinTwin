import { currency } from './format';
import { simulateLocalScenario, MODEL_OPTIONS, SCENARIO_PRESETS } from './twinEngine';

export const shortcuts = [
  { id: 'vehicle', label: 'Car purchase', question: 'I buy a car' },
  { id: 'home', label: 'Home purchase', question: 'I buy a home' },
  { id: 'inflation', label: 'Inflation shock', question: 'Prices jump' },
];
export const periods = [6, 12, 24, 36, 60];

export function selection(params) {
  const key = params.get('scenario');
  return {
    scenario: Object.hasOwn(SCENARIO_PRESETS, key) ? key : 'vehicle',
    horizon: periods.find((n) => String(n) === params.get('horizon')) ?? 12,
    model: MODEL_OPTIONS.find((m) => m.id === params.get('model'))?.id ?? 'xgboost',
  };
}

export function difference(delta, saved = false) {
  if (!Number.isFinite(delta)) return 'Unavailable';
  if (delta === 0) return 'No change';
  return currency(Math.abs(delta)) + (delta < 0 ? ' less' : ' more') + (saved ? ' saved' : '');
}

// Monthly savings are already rounded to paise. Sum in paise to avoid spurious changes.
export function accumulate(baseline, alternative, horizon = baseline?.length) {
  if (!horizon || baseline?.length !== horizon || alternative?.length !== horizon) return null;
  let current = 0,
    proposed = 0;
  const rows = [{ month: 'Start', current: 0, alternative: 0, delta: 0 }];
  for (let i = 0; i < horizon; i++) {
    const a = baseline[i],
      b = alternative[i];
    if (
      !Number.isFinite(a?.savings) ||
      !Number.isFinite(b?.savings) ||
      a.month !== b.month ||
      a.month == null ||
      a.index !== b.index ||
      (a.index != null && a.index !== i + 1) ||
      (a.index == null && a.month !== 'M' + (i + 1) && a.month !== i + 1)
    )
      return null;
    current += Math.round(a.savings * 100);
    proposed += Math.round(b.savings * 100);
    rows.push({
      month: a.month,
      current: current / 100,
      alternative: proposed / 100,
      delta: (proposed - current) / 100,
    });
  }
  return rows;
}

export function comparePlans(profile, months, { scenario, model, horizon }) {
  if (!months.length) return {};
  const simulate = (key) => simulateLocalScenario(profile, months, key, model, horizon);
  const results = {};
  let baseline;
  try {
    baseline = simulate('baseline');
  } catch {
    return results;
  }
  for (const key of new Set([...shortcuts.map((item) => item.id), scenario])) {
    try {
      const alternative = simulate(key);
      const rows = accumulate(baseline, alternative, horizon);
      if (rows) results[key] = { rows, baseline, alternative };
    } catch {
      // An unavailable preset must not hide the other comparisons.
      continue;
    }
  }
  return results;
}
