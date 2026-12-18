import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Table2, X } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { currency } from '../../lib/format';
import { difference, periods, shortcuts } from '../../lib/savingsComparison';
import { SCENARIO_PRESETS } from '../../lib/twinEngine';
import { ScenarioIcon } from '../TwinIcons';
import useReducedMotion from '../../lib/useReducedMotion';

const axisAmounts = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 2 });
const axisLabel = (value) => (value === 0 ? '₹0' : axisAmounts.format(value));

function Readout({ active, payload, plan }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="hz-tip">
      <b>{row.month}</b>
      <div>
        Current plan <strong>{currency(row.current)}</strong>
      </div>
      <div>
        {plan} <strong>{currency(row.alternative)}</strong>
      </div>
      <div>{difference(row.delta)}</div>
    </div>
  );
}

function Plot({ rows, name }) {
  const fill = useId().replaceAll(':', '');
  const reduced = useReducedMotion();
  const [compact, setCompact] = useState(false);
  const last = rows.length - 1;
  const values = rows.flatMap((row) => [row.current, row.alternative]);
  const range = Math.max(...values, 0) - Math.min(...values, 0);
  const unit = 10 ** Math.floor(Math.log10(range || 1));
  const low = Math.floor(Math.min(...values, 0) / unit) * unit;
  const high = range ? Math.ceil(Math.max(...values, 0) / unit) * unit : 1;
  const ticks = Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4);
  const endPoint = (color) =>
    function dot({ cx, cy, index }) {
      return index === last ? (
        <circle key={index} cx={cx} cy={cy} r={5} stroke="var(--panel)" strokeWidth={2} fill={color} />
      ) : (
        <g key={index} />
      );
    };
  return (
    <div className="hz-plot">
      <ResponsiveContainer width="100%" height="100%" onResize={(width) => setCompact(width < 440)}>
        <ComposedChart accessibilityLayer data={rows} margin={{ top: 15, right: 17, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity=".18" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="4 4" />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            tick={{ fill: 'var(--muted)' }}
            ticks={Array.from(
              { length: compact ? 5 : 7 },
              (_, i) => rows[Math.round((i * last) / (compact ? 4 : 6))].month,
            )}
            interval={0}
          />
          <YAxis
            tickFormatter={axisLabel}
            tickLine={false}
            axisLine={false}
            width={60}
            tick={{ fill: 'var(--muted)' }}
            domain={[low, high]}
            ticks={ticks}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 4' }}
            content={<Readout plan={name} />}
          />
          <Area
            dataKey="current"
            baseValue={0}
            fill={'url(#' + fill + ')'}
            fillOpacity={1}
            stroke="var(--accent)"
            strokeWidth={3}
            isAnimationActive={!reduced}
            animationDuration={340}
            dot={endPoint('var(--accent)')}
          />
          <Line
            dataKey="alternative"
            stroke="var(--other)"
            strokeWidth={3}
            strokeDasharray="7 5"
            dot={endPoint('var(--other)')}
            isAnimationActive={!reduced}
            animationDuration={340}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function SavingsComparison({ comparison, advanced = false, metric = 'total' }) {
  const { results, scenario, horizon, update, latest, retry, household } = comparison;
  const result = results[scenario];
  const table = useRef(null);
  const title = {
    total: 'Projected savings',
    savings: 'Monthly savings',
    expense: 'Expenses',
    income: 'Income',
    netWorth: 'Cumulative cash flow',
  }[metric];
  const name = shortcuts.find((item) => item.id === scenario)?.label ?? SCENARIO_PRESETS[scenario].name;
  const choices = advanced ? Object.values(SCENARIO_PRESETS) : shortcuts;
  const terms = advanced ? periods : periods.filter((n) => n <= 24 || n === horizon);
  const rows =
    metric === 'total'
      ? result?.rows
      : result?.baseline.map((base, i) => {
          const value = result.alternative[i][metric];
          return {
            month: base.month,
            current: base[metric],
            alternative: value,
            delta: value - base[metric],
          };
        });
  const last = rows?.at(-1);
  return (
    <section className="hz-panel hz-forecast" id="hz-comparison" tabIndex={-1} aria-label={title}>
      <div className="hz-row">
        <h3>{title}</h3>
        <div className="hz-terms" role="group" aria-label="Projection period">
          {terms.map((n) => (
            <button
              key={n}
              aria-label={n + ' months'}
              aria-pressed={horizon === n}
              onClick={() => update({ horizon: n })}
            >
              {n} mo
            </button>
          ))}
        </div>
      </div>
      {!latest ? (
        <div className="hz-empty">
          <p>Add a monthly record to compare your savings, or explore a separate demo household.</p>
          <div className="hz-actions">
            <Link className="hz-primary" to="/records">
              Add records
            </Link>
            <button onClick={() => update({ preview: 'demo' })}>Preview demo</button>
          </div>
        </div>
      ) : (
        <>
          {metric === 'total' && <small>Estimated savings over {horizon} months, excluding any starting balance.</small>}
          <div className="hz-legend">
            <div>
              <small>
                <i />
                Current plan
              </small>
              <strong>{last ? currency(last.current) : 'Unavailable'}</strong>
            </div>
            <div>
              <small>
                <i />
                {name}
              </small>
              <strong>{last ? currency(last.alternative) : 'Unavailable'}</strong>
            </div>
            <label className="hz-select">
              <ScenarioIcon id={scenario} />
              <select
                aria-label="Scenario"
                value={scenario}
                onChange={(e) => update({ scenario: e.target.value })}
              >
                {!choices.some((item) => item.id === scenario) && <option value={scenario}>{name}</option>}
                {choices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label || item.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
          </div>
          {last ? (
            <>
              <Plot rows={rows} name={name} />
              <div className="hz-row hz-impact">
                <div aria-live="polite">
                  <b>{difference(last.delta, metric === 'total')}</b>{' '}
                  {metric === 'total' ? 'over ' + horizon + ' months' : 'in month ' + horizon}
                </div>
                <button
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    table.current.showModal();
                  }}
                >
                  <Table2 size={17} />
                  Monthly data
                </button>
              </div>
              <dialog ref={table} className="hz-panel hz-table" aria-label="Monthly data">
                <div className="hz-row">
                  <h2>{title}</h2>
                  <form method="dialog">
                    <button aria-label="Close">
                      <X />
                    </button>
                  </form>
                </div>
                <small>
                  {household} · {horizon} months · Illustrative estimates
                </small>
                <div className="hz-scroll" tabIndex={0} role="region" aria-label="Monthly comparison">
                  <table>
                    <thead>
                      <tr>
                        {['Month', 'Current plan', name, 'Difference'].map((label) => (
                          <th key={label} scope="col">
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row.month}>
                          <th scope="row">{row.month}</th>
                          <td data-label="Current plan">{currency(row.current)}</td>
                          <td data-label={name}>{currency(row.alternative)}</td>
                          <td data-label="Difference">{currency(row.delta)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </dialog>
            </>
          ) : (
            <div role="alert">
              Comparison unavailable. <button onClick={retry}>Retry comparison</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
