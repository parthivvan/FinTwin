import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { buildProfile, demoMonths } from '../lib/twinEngine';
import { sortByMonthAsc } from '../lib/format';
import { comparePlans, selection } from '../lib/savingsComparison';
import useReducedMotion from '../lib/useReducedMotion';

export default function useSavingsComparison({ user, months: records, demoMonths: demo = demoMonths }) {
  const [params, setParams] = useSearchParams();
  const { scenario, horizon, model } = selection(params);
  const [attempt, retry] = useState(0);
  const reduced = useReducedMotion();
  const preview = !records.length && (!user || params.get('preview') === 'demo');
  const source = preview ? demo : records;
  const months = useMemo(() => sortByMonthAsc(source), [source]);
  const profile = useMemo(() => buildProfile(months), [months]);
  const results = useMemo(
    () => comparePlans(profile, months, { scenario, model, horizon, attempt }),
    [profile, months, scenario, model, horizon, attempt],
  );

  const query = (changes) => {
    const next = new URLSearchParams({ scenario, horizon, ...changes });
    if (model !== 'xgboost' && !next.has('model')) next.set('model', model);
    if (preview && user && !next.has('preview')) next.set('preview', 'demo');
    return next;
  };
  return {
    results,
    scenario,
    model,
    horizon,
    months,
    profile,
    latest: months.at(-1),
    household: preview || user?.isDemo ? 'Demo household' : user?.name || 'Your household',
    update: (changes) => setParams(query(changes)),
    path: (route) => route + '?' + query(),
    retry: () => retry((n) => n + 1),
    focusChart: () => {
      const chart = document.getElementById('hz-comparison');
      chart?.focus({ preventScroll: true });
      chart?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth', block: 'center' });
    },
  };
}
