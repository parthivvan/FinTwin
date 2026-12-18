import { describe, expect, it } from 'vitest';
import { buildInsight, buildProfile, buildForecast } from './twinEngine';

describe('Local Coach explanations', () => {
  const ask = (question, months) => {
    const profile = buildProfile(months);
    return buildInsight(question, profile, buildForecast(profile, months, 6)).answer;
  };

  it('does not describe missing records as a zero balance', () => {
    expect(ask('How much could I save?', [])).toContain('Records');
  });

  it('explains a deficit without promising loan coverage', () => {
    const months = [{ month: '2026-01', activeIncome: 100, moneySpent: 200 }];
    expect(ask('How much could I save?', months)).toContain('exceed income');
  });

  it('does not report a percentage for zero income', () => {
    const months = [{ month: '2026-01', activeIncome: 0, emiMonthly: 200 }];
    expect(ask('What share of my pay goes to loans?', months)).not.toContain('%');
  });
});
