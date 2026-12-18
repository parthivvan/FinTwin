import { useState } from 'react';
import { Link } from 'react-router-dom';
import useSavingsComparison from '../hooks/useSavingsComparison';
import { usePageTitle } from '../lib/hooks';
import { MODEL_OPTIONS, SCENARIO_PRESETS } from '../lib/twinEngine';
import { currency, formatMonthLong } from '../lib/format';
import { ScenarioIcon } from '../components/TwinIcons';
import SavingsComparison from '../components/horizon/SavingsComparison';
import HowItWorksDialog from '../components/horizon/HowItWorksDialog';

export default function ScenariosPage(props) {
  usePageTitle('Scenarios — FinTwinAI');
  const comparison = useSavingsComparison(props);
  const { results, scenario, model, household, horizon, months, latest, path, update } = comparison;
  const [metric, setMetric] = useState('total');
  const preset = SCENARIO_PRESETS[scenario];
  const data = results[scenario];
  const difference = data && data.alternative.at(-1).savings - data.baseline.at(-1).savings;
  const examples = {
    baseline: 'What if nothing changes?',
    inflation: 'What if prices rise faster?',
    home: 'What if I buy a home?',
    mba: 'What if I go back to school?',
    jobloss: 'What if I take time off work?',
    downturn: 'What if the economy slows down?',
    vehicle: 'What if I buy a car?',
  };
  return (
    <div className="hz-wrap hz-dash scenarios-page">
      <div className="hz-row">
        <div>
          <small>
            {household}
            {latest && ' · ' + formatMonthLong(latest.month)}
          </small>
          <h1>Scenarios</h1>
          <p>{!props.months.length && latest ? 'You’re using example records. ' : ''}Choose a change below to compare it with the current plan.</p>
        </div>
        <Link className="hz-outline" to={path('/dashboard')}>
          Open dashboard
        </Link>
      </div>
      <div className="hz-plots">
        <SavingsComparison comparison={comparison} advanced metric={metric} />
        <section className="hz-panel hz-settings">
          <h3>What changed?</h3>
          <p>{examples[scenario]}</p>
          {data && (
            <p>
              In month {horizon}, you’d have <b>{difference === 0 ? 'the same amount' : currency(Math.abs(difference)) + (difference < 0 ? ' less' : ' more')}</b> than under the current plan after expenses.
            </p>
          )}
          {preset.debtShock > 0 && <p>This example uses existing debt. It doesn’t calculate a new loan or include a purchase price.</p>}
          <details className="plan-options"><summary>Change chart and assumptions</summary>
          <p>{preset.description}</p>
          <p>Income adjustment {Math.round(preset.incomeShock * 100)}% · Spending adjustment +{Math.round(preset.expenseShock * 100)}%</p>
          {data && <p>Extra loan cost each month: {currency(data.alternative.at(-1).debtDrag)} (2% of {Math.round(preset.debtShock * 100)}% of the loan balance).</p>}

          <label>
            Spending assumption
            <select value={model} onChange={(e) => update({ model: e.target.value })}>
              {MODEL_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            What to show
            <select value={metric} onChange={(e) => setMetric(e.target.value)}>
              <option value="total">Projected savings</option>
              <option value="savings">Monthly savings</option>
              <option value="income">Income</option>
              <option value="expense">Expenses</option>
              <option value="netWorth">Cumulative cash flow</option>
            </select>
          </label>
          </details>
          <small>{months.length} recorded months · Illustrative estimates</small>
          <Link to="/decision">Open Decision Lab for loan details →</Link>
        </section>
      </div>
      <h2>All scenarios</h2>
      <div className="hz-presets">
        {Object.values(SCENARIO_PRESETS).map((item) => (
          <button
            key={item.id}
            aria-pressed={item.id === scenario}
            onClick={() => {
              update({ scenario: item.id });
              comparison.focusChart();
            }}
          >
            <ScenarioIcon id={item.id} size={22} />
            <span>
              {item.name}
              <small>{examples[item.id]}</small>
            </span>
          </button>
        ))}
      </div>
      <HowItWorksDialog comparison={comparison} />
    </div>
  );
}
