import { CirclePlay } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '../lib/hooks';
import { currency, formatMonthLong } from '../lib/format';
import useSavingsComparison from '../hooks/useSavingsComparison';
import ScenarioShortcuts from '../components/horizon/ScenarioShortcuts';
import SavingsComparison from '../components/horizon/SavingsComparison';
import HowItWorksDialog from '../components/horizon/HowItWorksDialog';
import './LandingPage.css';

export default function LandingPage(props) {
  usePageTitle('FinTwinAI — Compare your savings');
  const comparison = useSavingsComparison(props);
  const { household, latest, profile, path, focusChart } = comparison;
  return (
    <>
      <section className="hz-landscape">
        <div className="hz-wrap hz-copy">
          <div className="hz-label">{(!props.months.length && latest) || props.user?.isDemo ? "Explore with example numbers" : "Your financial records"}</div>
          <h1>
            One decision.
            <br />
            <em>Two futures.</em>
          </h1>
          <p>See where your money goes and how a big purchase could change your savings.</p>
          <div className="hz-actions">
            <button className="hz-primary" onClick={focusChart}>
              Try a scenario
            </button>
            <Link className="hz-outline" to={path('/dashboard')}>Open dashboard</Link>
            <button
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                document.getElementById('hz-how').showModal();
              }}
            >
              <CirclePlay size={21} />
              How it works
            </button>
          </div>
        </div>
      </section>
      <ScenarioShortcuts comparison={comparison} />
      <section className="hz-wrap hz-lab">
        <div>
          <small>
            {household}
            {latest && ' · ' + formatMonthLong(latest.month)}
          </small>
          <h2>Follow both paths.</h2>
          <p>Compare projected savings for the same household with and without a change to its budget.</p>
          <div className="hz-actions">
            <Link className="hz-outline" to={path('/dashboard')}>
              View cash flow
            </Link>
            <Link to={path('/scenarios')}>All scenarios</Link>
          </div>
        </div>
        <SavingsComparison comparison={comparison} />
      </section>
      <div className="hz-wrap hz-tools">
        {latest && (
          <details>
            <summary>Household details</summary>
            <dl>
              <dt>Monthly balance</dt>
              <dd>{currency(profile.savings)}</dd>
              <dt>Debt-to-income ratio</dt>
              <dd>
                {profile.income > 0 ? Math.round((profile.emi / profile.income) * 100) + '%' : 'Unavailable'}
              </dd>
              <dt>Credit score</dt>
              <dd>{profile.creditScore > 0 ? profile.creditScore + ' / 900' : 'Unavailable'}</dd>
            </dl>
          </details>
        )}
        <Link to="/decision">Open Decision Lab</Link>
        {!props.user && !props.months.length && <button onClick={props.onQuickDemo}>Explore demo</button>}
        <Link to="/chat">Ask Coach</Link>
        <Link to="/agents">Specialists</Link>
      </div>
      <HowItWorksDialog comparison={comparison} />
    </>
  );
}
