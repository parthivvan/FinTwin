import { ScenarioIcon } from '../TwinIcons';
import { difference, shortcuts } from '../../lib/savingsComparison';

export default function ScenarioShortcuts({ comparison }) {
  const { horizon, results, scenario, update, focusChart } = comparison;
  return (
    <section className="hz-shortcuts" aria-label="Try a scenario">
      <div className="hz-wrap">
        <div>
          <small className="hz-label">Decision Lab</small>
          <h2>What if…</h2>
        </div>
        {shortcuts.map(({ id, question }) => {
          const last = results[id]?.rows.at(-1);
          return (
            <button
              key={id}
              aria-pressed={scenario === id}
              onClick={() => {
                update({ scenario: id });
                focusChart();
              }}
            >
              <i>
                <ScenarioIcon id={id} size={24} />
              </i>
              <span>
                {question}
                <small>
                  {last ? difference(last.delta) + ' in ' + horizon + ' months' : 'View comparison'}
                </small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
