import { currency, latestByMonth, formatMonthLabel } from '../lib/format';
import './CashFlow.css';

export default function CashFlow({ months, profile }) {
  const month = latestByMonth(months);
  if (!month) return null;
  const items = [
    [profile.savings < 0 ? 'Shortfall' : 'Left over', profile.savings, profile.savings < 0 ? 'fourth' : 'accent'],
    ['Spending', Number(month.moneySpent), 'other'],
    ['Loan payments', Number(month.emiMonthly), 'third'],
    ['Fees', Number(month.miscellaneousCharges), 'fourth'],
  ];
  const total = items.reduce((sum, [, value]) => sum + value, 0);
  const draw = total > 0 && items.every(([, value]) => value >= 0) && Math.abs(total - profile.income) < 0.01;
  return (
    <figure className="flow night">
      <figcaption>
        <span>{formatMonthLabel(month.month)} income</span>
        <strong>{currency(profile.income)}</strong>
        <span>Money spent {currency(profile.outflow)}</span>
      </figcaption>
      {draw && (
        <svg viewBox="0 0 460 224" preserveAspectRatio="none" aria-hidden="true">
          {items.map(([label, value, color], i) => {
            const start = (items.slice(0, i).reduce((n, [, v]) => n + v, 0) * 136) / total;
            const height = (value * 136) / total;
            const y = 44 + start,
              end = start + i * 28;
            return (
              <path
                key={label}
                fill={'var(--' + color + ')'}
                d={`M0 ${y} C240 ${y} 220 ${end} 460 ${end} v${height} C220 ${end + height} 240 ${y + height} 0 ${y + height}Z`}
              />
            );
          })}
        </svg>
      )}
      <dl>
        {items.map(([label, value, color]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd style={{ '--series': 'var(--' + color + ')' }}>{currency(value)}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}
