import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from './lib/hooks';
import { formatMonthLong } from './lib/format';
import { cashFlow } from './lib/cashFlow';
import useSavingsComparison from './hooks/useSavingsComparison';
import CashFlowSummary from './components/horizon/CashFlowSummary';
import SavingsComparison from './components/horizon/SavingsComparison';
import IncomeSplit from './components/horizon/IncomeSplit';
import ScenarioShortcuts from './components/horizon/ScenarioShortcuts';
import HowItWorksDialog from './components/horizon/HowItWorksDialog';
import ForecastDetails from './components/horizon/ForecastDetails';

export default function DashboardPage(props) {
  usePageTitle('Dashboard — FinTwinAI');
  const comparison = useSavingsComparison(props);
  const { months, latest, household, path } = comparison;
  const [month, setMonth] = useState('');
  const history = months.map(cashFlow);
  const index = history.findIndex((row) => row.month === month);
  const selected = index < 0 ? history.length - 1 : index;
  const record = history[selected];
  return (
    <>
      <div className="hz-wrap hz-dash">
        {record && !props.months.length && <p className="cash-guide">These example numbers aren’t in your records. <Link to="/records">Add your first month</Link> to see your own numbers.</p>}
        <CashFlowSummary history={history} selected={selected} onChange={setMonth} household={household} />
        {record && record.month !== latest.month && (
          <p role="status">
            The forecast uses your latest household profile from {formatMonthLong(latest.month)}. The cards
            and income split show {formatMonthLong(record.month)}.
          </p>
        )}
        {record && <p className="cash-guide">{record.balance < 0 ? 'More went out than came in this month.' : record.balance === 0 ? 'Your income and spending matched this month.' : 'Money left is what remains after expenses and loan payments.'} The chart estimates what could change next.</p>}
        <div className={record ? 'hz-plots' : 'hz-empty'}>
          <SavingsComparison comparison={comparison} />
          {record && <IncomeSplit key={record.month} record={record} />}
        </div>
        <div className="hz-tools">
          <Link to={path('/scenarios')}>All scenarios</Link>
          <Link to="/decision">Open Decision Lab</Link>
          <Link to="/records">Manage records</Link>
          <Link to="/chat">Ask Coach</Link>
          <Link to="/agents">Specialists</Link>
        </div>
        {record && <ForecastDetails {...props} comparison={comparison} record={record} />}
      </div>
      {record && <ScenarioShortcuts comparison={comparison} />}
      <HowItWorksDialog comparison={comparison} />
    </>
  );
}
