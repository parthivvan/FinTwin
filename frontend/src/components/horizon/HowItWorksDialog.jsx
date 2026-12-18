import { X } from 'lucide-react';
import { formatMonthLong } from '../../lib/format';
import { SCENARIO_PRESETS, MODEL_OPTIONS } from '../../lib/twinEngine';

export default function HowItWorksDialog({ comparison }) {
  const { household, latest, horizon, scenario, model } = comparison;
  const preset = SCENARIO_PRESETS[scenario];
  return (
    <dialog className="hz-panel" id="hz-how" aria-labelledby="hz-how-title">
      <div className="hz-row">
        <h2 id="hz-how-title">How it works</h2>
        <form method="dialog">
          <button aria-label="Close">
            <X />
          </button>
        </form>
      </div>
      <p>
        <strong>{household}</strong> ·{' '}
        {latest ? formatMonthLong(latest.month) : 'Add records or preview a demo household'} · {horizon}{' '}
        months
      </p>
      <p>
        Both plans start at ₹0 and use the latest income, spending, fees, loan payments and outstanding debt.
        We add each month’s savings or shortfall to the running total.
      </p>
      <p>
        Both use the {MODEL_OPTIONS.find((m) => m.id === model).name.toLowerCase()} setting, recent spending
        changes and a 6.5% annual inflation assumption.
      </p>
      <p>
        <strong>{preset.name}</strong> applies an expense adjustment of{' '}
        {Math.round(preset.expenseShock * 100)} percentage points and an income adjustment of{' '}
        {Math.round(preset.incomeShock * 100)}%. The extra monthly debt cost is{' '}
        {(preset.debtShock * 2).toFixed(2)}% of outstanding debt.
      </p>
      <p>
        The difference shows how much more or less you could save. These illustrative estimates exclude actual
        purchase prices, down payments and loan schedules.
      </p>
    </dialog>
  );
}
