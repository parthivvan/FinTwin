import { useEffect, useRef, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import useReducedMotion from '../lib/useReducedMotion';
import { currency } from '../lib/format';
import './AllocationChart.css';

const categories = {
  'Living Expenses': ['Spending', 'teal'],
  'EMI Obligations': ['Loan payments', 'blue'],
  'Misc Fees': ['Fees', 'gold'],
  'Investable Savings': ['Left over', 'saving'],
};

// The ledger supplies a positive magnitude for the deficit. Including that
// magnitude in the denominator would double-count the unfunded outflow.
export default function AllocationChart({ data }) {
  const [highlight, setHighlight] = useState(null);
  const plot = useRef(null);
  const [visible, setVisible] = useState(false);
  const reduced = useReducedMotion();
  const deficit = data.find((item) => item.name === 'Monthly Deficit')?.value ?? 0;
  const parts = data
    .filter((item) => item.name !== 'Monthly Deficit' && item.value > 0)
    .map((item) => {
      const [name, color] = categories[item.name] ?? [item.name, 'teal'];
      return { name, value: Number(item.value), fill: 'var(--chart-' + color + ')' };
    });
  const total = parts.reduce((n, item) => n + item.value, 0);
  const hasData = total > 0;
  const selected = parts.find((item) => item.name === highlight);
  // Do not mount Recharts in a collapsed sidebar or unmeasured grid cell.
  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const measure = () => setVisible(element.clientWidth > 0 && element.clientHeight > 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasData]);
  if (!total) return <p role="status">No allocation to display. Add income or spending to this month.</p>;
  return (
    <figure className="allocation" aria-label="Monthly allocation in rupees">
      <div className="allocation-body">
        <div ref={plot} className="allocation-plot" aria-hidden="true">
          {visible && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={parts}
                  dataKey="value"
                  nameKey="name"
                  startAngle={90}
                  endAngle={-270}
                  innerRadius="72%"
                  outerRadius="96%"
                  paddingAngle={parts.length > 1 ? 2 : 0}
                  isAnimationActive={!reduced}
                  animationDuration={180}
                  onMouseEnter={(part) => setHighlight(part.name)}
                  onMouseLeave={() => setHighlight(null)}
                  onClick={(part) => setHighlight(part.name)}
                  rootTabIndex={-1}
                >
                  {parts.map((part) => (
                    <Cell key={part.name} fill={part.fill} opacity={selected && selected !== part ? 0.4 : 1} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          )}
          <div className="allocation-total">
            <span>{selected?.name ?? (deficit ? 'Outflow' : 'Income')}</span>
            <strong>{currency(selected?.value ?? total)}</strong>
          </div>
        </div>
        <div className="allocation-list" role="group" aria-label="Highlight a category">
          {parts.map((part) => (
            <button
              key={part.name}
              type="button"
              aria-pressed={selected === part}
              onClick={() => setHighlight(selected === part ? null : part.name)}
            >
              <i aria-hidden="true" style={{ background: part.fill }} />
              <span>{part.name}</span>
              <small>{((part.value / total) * 100).toFixed(1)}%</small>
              <strong>{currency(part.value)}</strong>
            </button>
          ))}
        </div>
      </div>
      {deficit > 0 && (
        <figcaption>
          Spending exceeds income by <strong>{currency(deficit)}</strong>. Percentages use total outflow.
        </figcaption>
      )}
    </figure>
  );
}
