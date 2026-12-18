import { Wallet, ChartPie, Coins, Calendar, ChevronDown } from 'lucide-react';
import { currency, formatMonthLong } from '../../lib/format';
import { changeLabel } from '../../lib/cashFlow';

function Sparkline({ values }) {
  const low = Math.min(...values);
  const spread = Math.max(...values) - low;
  const points = values.map((value, i) => [
    85 - (values.length - 1 - i) * 16,
    spread ? 29 - ((value - low) / spread) * 24 : 17,
  ]);
  const [cx, cy] = points.at(-1);
  return (
    <svg viewBox="0 0 90 34" width="90" aria-hidden="true">
      <polyline
        points={points.join(' ')}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <circle cx={cx} cy={cy} r={4} fill="currentColor" stroke="var(--panel)" strokeWidth={1.5} />
    </svg>
  );
}

export default function CashFlowSummary({ history, selected, onChange, household }) {
  const record = history[selected];
  const recent = history.slice(Math.max(0, selected - 5), selected + 1);
  return (
    <section>
      <div className="hz-row hz-heading">
        <div>
          <small>{household}</small>
          <h1>Your cash flow</h1>
        </div>
        {record && (
          <label className="hz-select">
            <Calendar size={18} />
            <select
              aria-label="Statement month"
              value={record.month}
              onChange={(e) => onChange(e.target.value)}
            >
              {history.map((row) => (
                <option key={row.month} value={row.month}>
                  {formatMonthLong(row.month)}
                </option>
              ))}
            </select>
            <ChevronDown size={16} />
          </label>
        )}
      </div>
      {record && (
        <div className="hz-metrics" aria-live="polite">
          {[
            [Wallet, 'Money received', 'income'],
            [ChartPie, 'Money spent', 'outflow'],
            [Coins, record.balance < 0 ? 'Shortfall' : 'Money left', 'balance'],
          ].map(([Icon, title, key]) => (
            <article key={key} className="hz-panel">
              <small>
                <Icon size={18} />
                {title}
              </small>
              <div className="hz-row">
                <strong>{currency(record[key])}</strong>
                <Sparkline values={recent.map((r) => r[key])} />
              </div>
              <span>{changeLabel(record, history[selected - 1], key)}</span>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
