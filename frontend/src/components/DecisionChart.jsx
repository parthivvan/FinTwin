import { compactINR } from '../lib/chartFormat';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { currency, formatMonthLabel } from '../lib/format';

export default function DecisionChart({ baseline, purchase }) {
  const data = purchase.map((row, i) => ({
    month: row.month, Purchase: row.cash, Baseline: baseline[i].cash,
  }));
  const tick = { fill: 'var(--text-secondary)', fontSize: 'var(--tiny)' };
  return (
    <ResponsiveContainer width="100%" height={250}>
      <LineChart accessibilityLayer data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--border-medium)" strokeDasharray="3 4" />
        <XAxis dataKey="month" minTickGap={32} tick={tick} tickFormatter={formatMonthLabel} />
        <YAxis width={68} tick={tick} tickFormatter={compactINR} />
        <Tooltip isAnimationActive={false} formatter={currency} labelFormatter={formatMonthLabel}
          contentStyle={{ background: 'var(--bg-card)', borderColor: 'var(--border-medium)', borderRadius: 'var(--corner)' }} />
        <Line dataKey="Baseline" stroke="var(--other)" strokeDasharray="6 4" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line dataKey="Purchase" stroke="var(--accent)" strokeWidth={3} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
