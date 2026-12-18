import { formatMonthLong, toNumber } from './format';

export function cashFlow(record) {
  const income = toNumber(record.activeIncome) + toNumber(record.passiveIncome);
  const spending = toNumber(record.moneySpent);
  const fees = toNumber(record.miscellaneousCharges);
  const emi = toNumber(record.emiMonthly);
  const outflow = spending + fees + emi;
  const balance = income - outflow;
  return {
    month: record.month,
    income,
    spending,
    fees,
    emi,
    outflow,
    balance,
    rate: income > 0 ? ((balance / income) * 100).toFixed(1) + '%' : 'Unavailable',
  };
}

export function changeLabel(current, previous, key) {
  if (!previous || !previous[key]) return 'Change unavailable';
  const date = new Date(current.month + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() - 1);
  if (date.toISOString().slice(0, 7) !== previous.month) return 'Change unavailable';
  const change = ((current[key] - previous[key]) / Math.abs(previous[key])) * 100;
  return (
    (change > 0 ? '+' : '') + change.toFixed(1) + '% vs ' + formatMonthLong(previous.month).split(' ')[0]
  );
}
