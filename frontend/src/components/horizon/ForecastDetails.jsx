import { useState } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import { currency } from '../../lib/format';
import { compactINR } from '../../lib/chartFormat';
import useReducedMotion from '../../lib/useReducedMotion';
import AllocationChart from '../AllocationChart';

const metrics = {
  expense: 'Projected Expenses',
  income: 'Estimated income',
  savings: 'Projected Savings',
  netWorth: 'Cumulative cash flow',
};

export default function ForecastDetails({
  comparison,
  record,
  graphMetric,
  setGraphMetric,
  graphType,
  setGraphType,
  latestInsight,
}) {
  const reduced = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const { horizon, results, scenario, profile, months } = comparison;
  const forecast = results[scenario]?.baseline;
  const pie = graphType === 'pie';
  const bars = graphType === 'bar';
  const Chart = bars ? BarChart : LineChart;
  const Series = bars ? Bar : Line;
  const allocation = [
    { name: 'Living Expenses', value: record.spending },
    { name: 'Loan payments', value: record.emi },
    { name: 'Other charges', value: record.fees },
    { name: record.balance < 0 ? 'Spent beyond income' : 'Money left', value: Math.abs(record.balance) },
  ];
  return (
    <details className="hz-details" onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>More forecast views</summary>
      <p>
        {months.length} recorded months · Income used for loan payments{' '}
        {profile.income > 0 ? ((profile.emi / profile.income) * 100).toFixed(1) + '%' : 'unavailable'} ·
        Credit score {profile.creditScore || 'unavailable'}
      </p>
      {expanded && forecast && (
        <>
          <div className="hz-presets">
            {Object.entries(metrics).map(([id, label]) => (
              <button
                key={id}
                aria-pressed={!pie && id === graphMetric}
                onClick={() => {
                  setGraphMetric(id);
                  if (pie) setGraphType('bar');
                }}
              >
                {label} <b>{currency(forecast.at(-1)[id])}</b>
              </button>
            ))}
          </div>
          <div className="hz-row">
            <h3>{pie ? 'Selected month allocation' : metrics[graphMetric] + ' · ' + horizon + ' months'}</h3>
            <div className="hz-terms">
              {[
                ['bar', 'Bars', 'Bar Chart'],
                ['line', 'Line', 'Line Chart'],
                ['pie', 'Allocation', 'Pie Breakdown'],
              ].map(([id, label, title]) => (
                <button
                  key={id}
                  title={title}
                  aria-pressed={graphType === id}
                  onClick={() => setGraphType(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {pie ? (
            <AllocationChart data={allocation} />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <Chart accessibilityLayer data={forecast} margin={{ top: 15, right: 20 }}>
                <CartesianGrid vertical={false} strokeDasharray="4 4" />
                <XAxis dataKey="month" stroke="var(--muted)" />
                <YAxis tickFormatter={compactINR} stroke="var(--muted)" width={64} />
                <Tooltip formatter={currency} isAnimationActive={false} />
                <Series
                  dataKey={graphMetric}
                  name={metrics[graphMetric]}
                  stroke="var(--accent)"
                  fill="var(--accent)"
                  isAnimationActive={!reduced}
                  animationDuration={200}
                />
              </Chart>
            </ResponsiveContainer>
          )}
        </>
      )}
      {latestInsight && (
        <p>
          {latestInsight.answer} <Link to="/chat">Ask Coach</Link>
        </p>
      )}
    </details>
  );
}
