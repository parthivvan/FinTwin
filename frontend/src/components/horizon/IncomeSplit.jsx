import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useState } from 'react';
import { currency, formatMonthLong } from '../../lib/format';
import useReducedMotion from '../../lib/useReducedMotion';

export default function IncomeSplit({ record }) {
  const [highlight, select] = useState('');
  const reduced = useReducedMotion();
  const parts = [
    { name: 'Left over', value: Math.max(record.balance, 0), color: 'var(--accent)' },
    { name: 'Spending', value: record.spending, color: 'var(--other)' },
    { name: 'Loan payments', value: record.emi, color: 'var(--third)' },
    { name: 'Fees', value: record.fees, color: 'var(--fourth)' },
  ];
  const visible = parts.filter((p) => p.value > 0);
  const total = visible.reduce((sum, p) => sum + p.value, 0);
  const active = visible.find((p) => p.name === highlight);
  return (
    <section className="hz-panel hz-split">
      <div className="hz-row">
        <h3>Income split</h3>
        <small>{formatMonthLong(record.month)}</small>
      </div>
      <div className="hz-breakdown">
        <div className="hz-ring">
          {total > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={visible}
                  dataKey="value"
                  innerRadius="69%"
                  outerRadius="98%"
                  startAngle={90}
                  endAngle={-270}
                  isAnimationActive={!reduced}
                  animationDuration={300}
                  rootTabIndex={-1}
                  onClick={(part) => select(part.name === highlight ? '' : part.name)}
                >
                  {visible.map((part) => (
                    <Cell key={part.name} fill={part.color} opacity={!active || active === part ? 1 : 0.38} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
          <div aria-live="polite">
            <strong
              className={
                !active && !record.income
                  ? 'hz-unavailable'
                  : !active && record.rate.length > 6
                    ? 'hz-long-rate'
                    : ''
              }
            >
              {active ? ((active.value / total) * 100).toFixed(1) + '%' : record.rate}
            </strong>
            <small>
              {active?.name ?? (record.balance < 0 || !record.income ? 'Savings rate' : 'Left over')}
            </small>
          </div>
        </div>
        <div className="hz-parts">
          {parts.map((part) => (
            <button
              key={part.name}
              aria-pressed={active === part}
              disabled={!part.value}
              onClick={() => select(active === part ? '' : part.name)}
            >
              <span>
                <i style={{ background: part.color }} />
                {part.name}
              </span>
              <b>{currency(part.value)}</b>
            </button>
          ))}
          {record.balance < 0 && (
            <p>
              Spending exceeded income by <b>{currency(Math.abs(record.balance))}</b>. The ring shows where the money went.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
