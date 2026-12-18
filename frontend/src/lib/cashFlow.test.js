import { it, expect } from 'vitest';
import { cashFlow, changeLabel } from './cashFlow';
import { demoMonths } from './twinEngine';
it('derives the historical statement independently of the forecast', () => {
  const [may, june] = demoMonths.slice(-2).map(cashFlow);
  expect(june).toMatchObject({ income: 115000, outflow: 70000, balance: 45000, rate: '39.1%' });
  expect(may).toMatchObject({ income: 110000, outflow: 66500, balance: 43500 });
  expect(changeLabel(june, may, 'balance')).toBe('+3.4% vs May');
  expect(changeLabel(june, null, 'balance')).toBe('Change unavailable');
  expect(changeLabel(june, { ...may, balance: 0 }, 'balance')).toBe('Change unavailable');
  expect(changeLabel(june, cashFlow(demoMonths[0]), 'income')).toBe('Change unavailable');
  expect(cashFlow({ activeIncome: 0, moneySpent: 20 })).toMatchObject({ balance: -20, rate: 'Unavailable' });
});
