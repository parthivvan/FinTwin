import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { usePageTitle } from '../lib/hooks';
import ErrorBoundary from '../components/ErrorBoundary';
import { getDecision, listDecisions, previewDecision, saveDecision } from '../api';
import { currency, formatMonthLabel, latestByMonth } from '../lib/format';
import { useFinTwin } from '../store/FinTwinContext';
import PriceComparison from '../components/PriceComparison';
import './DecisionPage.css';

const DecisionChart = lazy(() => import('../components/DecisionChart'));

const demoBasis = {month:'2026-01', income:51000, passive:1000, spending:30000, fees:1000, emi:5000, debt:80000};
const example = {cash:360000, contribution:0, assets:0, essential:36000, reserve:108000, price:600000, deposit:120000, apr:9,
  term:60, buy_in:1, goal:500000, due_in:36, existing_apr:0, depreciation:0, loss_start:1, loss_months:0};
const groups = [
  ['Your money today', [['cash','Cash you have now (₹)'],['assets','Other assets (₹)'],['essential','Monthly essentials (₹)'],['reserve','Cash to keep for emergencies (₹)'],['existing_apr','Existing loan annual rate (APR %)'],['contribution','Monthly investment transfer (₹)']]],
  ['Car purchase', [['price','Car price (₹)'],['deposit','Down payment (₹)'],['apr','Car loan annual rate (APR %)'],['term','Loan term (months)'],['buy_in','Purchase month (1 = next month)'],['depreciation','Car value lost each year (%)']]],
  ['Home savings goal', [['goal','House deposit target (₹)'],['due_in','Months from your last record']]],
  ['What if your income stops?', [['loss_start','Job loss starts in month'],['loss_months','Months without earned income']]]
];
const sectionHelp = {
  cash: 'Enter cash you can use now. Other assets are things you own besides that cash.',
  price: 'The down payment is what you pay up front. The rest is borrowed. Enter the yearly rate as a percentage.',
  goal: 'Enter how much you want to have saved for a home and how many months you have to save it.',
  loss_start: 'Leave months without earned income at zero to skip this. Month 1 is the month after your record.',
};
const integerFields = new Set(['term','buy_in','due_in','loss_start','loss_months']);
const sections = [['/dashboard','Overview'],['/decision','Simulator'],['/chat','Coach'],['/agents','Specialists']];
function basisFrom(row) {
  return {month:row.month,income:Number(row.activeIncome)+Number(row.passiveIncome), passive:Number(row.passiveIncome),
    spending:Number(row.moneySpent), fees:Number(row.miscellaneousCharges), emi:Number(row.emiMonthly), debt:Number(row.loansOutstanding)};
}
function dateAt(base,n) {
  if (n == null) return 'Beyond projection';
  const [year,month] = base.split('-').map(Number);
  return new Intl.DateTimeFormat('en-IN',{year:'numeric',month:'short'}).format(new Date(year,month-1+n,1));
}
function priceFrom(text) {
  const m = text.match(/(?:₹|rs\.?\s*|inr\s*)([\d,.]+)\s*(lakh|lac|crore|l\b)?|([\d,.]+)\s*(lakh|lac|crore)\b/i);
  if (!m) return null;
  const unit=(m[2]||m[4]||'').toLowerCase();
  return Number((m[1]||m[3]).replaceAll(',',''))*(unit==='crore'?10000000:unit?100000:1);
}
const rates = new Set(['apr', 'existing_apr', 'depreciation']);

// Pydantic serializes decimal amounts and rates as strings.
function validAmount(value) {
  return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== ''))
    && Number.isFinite(Number(value)) && Number(value) >= 0;
}

function validDecision(data) {
  const result = data?.result;
  const rows = result?.purchase?.rows;
  return typeof data?.ledger_revision === 'string' && /^\d{4}-\d{2}$/.test(data.basis?.month)
    && Object.keys(example).every(key => validAmount(data.inputs?.[key]))
    && result?.delayed && result.cheaper && Array.isArray(rows) && rows.length > 0
    && Array.isArray(result.baseline?.rows) && rows.length === result.baseline.rows.length
    && rows.every((row, i) => row?.month && Number.isFinite(row.cash) && Number.isFinite(result.baseline.rows[i]?.cash));
}

export default function DecisionPage() {
  const {user,months} = useFinTwin();
  const {pathname, search} = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(search);
  usePageTitle('Decision Lab | FinTwinAI');
  const selected = params.get('decision');
  const question = params.get('question') || '';
  const personal=Boolean(user && !user.isDemo);
  const latest=latestByMonth(months);
  const synthetic=!personal;
  const basis=latest ? basisFrom(latest) : synthetic ? demoBasis : null;
  const [form,setForm]=useState(()=>{
    const defaults={...example,price:question ? (priceFrom(question)??'') : example.price};
    if (personal) Object.assign(defaults,{cash:'',assets:'',essential:'',reserve:''});
    return defaults;
  });
  const [run,setRun]=useState(null), [history,setHistory]=useState([]), [error,setError]=useState('');
  const [busy,setBusy]=useState(false), [coach,setCoach]=useState('goal');
  const [editing,setEditing]=useState(!selected);
  const [retry, setRetry] = useState(0);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [historyError, setHistoryError] = useState(false);
  const submitted = useRef(null);
  const heading = useRef(null);
  const focusAfterAction = useRef(false);
  const alert = useRef(null);

  useEffect(() => {
    if (!personal) return;
    let alive = true;
    setHistoryError(false);
    listDecisions().then(items => {
      if (alive) setHistory(items);
    }).catch(() => { if (alive) setHistoryError(true); });
    return () => { alive = false; };
  }, [personal, selected, historyRetry]);

  useEffect(() => {
    if (selected && submitted.current === selected) {
      submitted.current = null;
      return;
    }
    setRun(null);
    setEditing(!selected);
    setError('');
    if (!selected) return;
    let alive = true;
    async function restore() {
      if (selected !== 'demo' && !personal) {
        setError('Sign in to the account that saved this decision, or start a new example.');
        return;
      }
      if (selected === 'demo' && personal) {
        setError('This link is for a sample household. Start a new decision with your own records.');
        return;
      }
      try {
        const data = personal ? await getDecision(selected)
          : JSON.parse(sessionStorage.getItem('fintwinai:demo-decision') || 'null');
        if (!alive) return;
        if (!validDecision(data)) throw new Error('Incomplete decision');
        setRun(data);
        setForm({...example, ...data.inputs});
      } catch {
        if (alive) setError(personal
          ? 'Could not open this decision. Check your connection and account, then try again.'
          : 'This example is unavailable in this tab. Open the original tab or start a new example.');
      }
    }
    restore();
    return () => { alive = false; };
  }, [selected, personal, retry]);

  useEffect(() => {
    if (error) alert.current?.focus();
    else if (run && focusAfterAction.current) heading.current?.focus({preventScroll: true});
    focusAfterAction.current = false;
  }, [error, run, editing]);
  function review(price) {
    setError('');
    const next = {...run.inputs,price};
    if (basis && basis.month !== run.basis.month) {
      const ordinal = month => Number(month.slice(0,4))*12+Number(month.slice(5));
      const elapsed = ordinal(basis.month)-ordinal(run.basis.month);
      for (const field of ['buy_in','due_in','loss_start']) next[field] = Math.max(1,Number(next[field])-elapsed);
      next.cash = '';
      next.assets = '';
      setError('You have a newer record. Confirm current balances and remaining event dates to save a new decision.');
    }
    focusAfterAction.current = true;
    setForm(next);
    setEditing(true);
    window.scrollTo({top:0,behavior:'instant'});
  }
  async function calculate(e) {
    e.preventDefault();
    if (!basis || busy) return;
    setBusy(true);setError('');
    try {
      const draft={basis,inputs:Object.fromEntries(Object.entries(form).map(([k,v])=>[k,Number(v)]))};
      const data=personal?await saveDecision(draft):await previewDecision(draft);
      if (!validDecision(data) || (personal && !data.id)) throw new Error('The response was incomplete. Check saved decisions before trying again.');
      const id=personal?String(data.id):'demo';
      focusAfterAction.current = true;
      setRun(data);
      setEditing(false);
      if (!personal) {
        try {
          sessionStorage.setItem('fintwinai:demo-decision', JSON.stringify(data));
        } catch {
          setError('This example is visible now, but browser storage is full or unavailable. Reloading may lose it.');
          return;
        }
      }
      submitted.current = selected === id ? null : id;
      navigate('/decision?decision='+encodeURIComponent(id));
      window.scrollTo({top:0,behavior:'instant'});
    } catch(e) {setError(e.name === 'AbortError' || e instanceof TypeError
      ? 'Could not reach the simulation service. Your entries are intact. Check your connection and try again.'
      : e.message || 'Calculation failed. Check your entries and try again.');}
    finally {setBusy(false);}
  }
  const res=run?.result, comparison=res?.purchase, base=res?.baseline;
  const view=pathname==='/chat'?'coach':pathname==='/agents'?'agents':'overview';
  const goalText=res && (res.delay==null?'The goal falls outside at least one projection.':
    res.delay===0?'The house deposit date stays the same.':'Buying the car delays the house deposit by '+res.delay+(res.delay === 1 ? ' month.' : ' months.'));
  const historyLink=(id)=>'/decision?decision='+id;
  return <div className="decision-page">
    <header className="decision-head"><div><p className="decision-household">{synthetic?'Example household':'Personal financial twin'}</p>
      <h1>Car purchase &amp; house deposit</h1><p>See how buying a car could change when you can afford a home deposit.</p></div>
      <Link to="/records">Monthly records →</Link>
      {selected && <Link to={pathname==='/decision'?'/dashboard':pathname}>Exit decision</Link>}</header>
    {error && <div role="alert" ref={alert} tabIndex={-1} className="decision-error">
      <p>{error}</p>
      {selected && !editing && !run && <div className="decision-choices">
        {personal && selected !== 'demo' && <button onClick={() => setRetry(n => n + 1)}>Try again</button>}
        {!personal && selected !== 'demo' && <Link to="/login">Sign in</Link>}
        <Link to="/decision" replace>
          {personal ? 'Start a new decision' : 'Start a new example'}
        </Link>
      </div>}
    </div>}
    {selected && !run && !editing && !error && <p role="status">Loading saved decision…</p>}
    {run && <nav aria-label="Decision views">{sections.map(([url,label])=><Link key={url} aria-current={pathname===url?'page':undefined}
      to={url+'?decision='+(run.id||'demo')}>{label}</Link>)}</nav>}
    {run && !editing && <>
      <section className="decision-result"><p className="decision-status" data-feasible={comparison.feasible}>{comparison.feasible?'Within your constraints':'Outside your constraints'}</p>
        <h2 ref={heading} tabIndex={-1}>{goalText}</h2><p>Based on {formatMonthLabel(run.basis.month)} · Car {currency(run.inputs.price)} · House target {currency(run.inputs.goal)}</p>
        <div className="decision-metrics">{[['Maximum car price',res.maximum_price==null?'Current plan already falls short':currency(res.maximum_price)],['Monthly car payment',currency(comparison.emi)],['House deposit ready',dateAt(run.basis.month,comparison.goal_month)],
          ['Lowest cash balance',currency(comparison.low_cash)],['How long savings last',comparison.runway==null?'Unknown':Math.max(0,comparison.runway)+' months']].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <p className="decision-limit"><strong>Limiting factor</strong> {res.binding}</p>
        <button type="button" onClick={()=>review(run.inputs.price)}>Change assumptions</button>
        <PriceComparison key={run.id || JSON.stringify(run.inputs)} run={run} onReview={review}/>
      </section>
      {view==='overview' && <section><h2>Cash after the purchase</h2><p>Dashed line for the current plan · Solid line for the purchase · Month-end cash in rupees</p>
        <ErrorBoundary fallback={<p role="status">Chart unavailable. Compare the figures in the table below.</p>}>
          <Suspense fallback={<div className="decision-chart-loading" role="status">Loading cash comparison…</div>}>
            <DecisionChart baseline={base.rows} purchase={comparison.rows} />
          </Suspense>
        </ErrorBoundary>
        <h3>Compare your options</h3><table><thead><tr><th>Decision</th><th>Deposit ready</th><th>Lowest cash</th></tr></thead><tbody>{[['Keep current plan',base],['Buy as entered',comparison],['Delay six months',res.delayed],['Spend 20% less',res.cheaper]].map(([label,r])=><tr key={label}><td>{label}</td><td>{dateAt(run.basis.month,r.goal_month)}</td><td>{currency(r.low_cash)}</td></tr>)}</tbody></table>
      </section>}
      {view==='coach' && <section><h2>Ask about this decision</h2><div className="decision-choices">{[['goal','Why did my house date change?'],['limit','What is the most I can spend?'],['runway','How long could my savings last?']].map(([id,label])=><button aria-pressed={coach===id} key={id} onClick={()=>setCoach(id)}>{label}</button>)}</div>
        <p aria-live="polite">{coach==='goal'?goalText+' The down payment uses '+currency(run.inputs.deposit)+' of cash and monthly payments are '+currency(comparison.emi)+'.':coach==='limit'?(res.maximum_price==null?'The current plan falls short even without the car.':'The maximum is '+currency(res.maximum_price)+' at the confirmed terms.')+' What limits the price: '+res.binding+'.':comparison.runway==null?'Enter essential spending to see how long your savings could last.':'At the lowest cash balance, cash covers '+Math.max(0,comparison.runway)+' months of the stated essential expenses.'}</p></section>}
      {view==='agents' && <section><h2>Specialist calculations</h2><dl>{[
        ['Spending','Observed monthly living expenses and fees: '+currency(Number(run.basis.spending)+Number(run.basis.fees))+'.'],
        ['Risk',comparison.reserve_breach==null?'Protected reserve holds throughout this projection.':'First reserve breach: '+dateAt(run.basis.month,comparison.reserve_breach)+'.'],
        ['Goal',goalText],['Investment',Number(run.inputs.contribution)>0?'Transferring '+currency(run.inputs.contribution)+' monthly gives a house date of '+dateAt(run.basis.month,comparison.goal_month)+'. Without the transfer: '+dateAt(run.basis.month,res.no_contribution?.goal_month)+'. Investment growth is assumed zero.':'No monthly investment transfer entered. Existing assets are held at their stated value.']
      ].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl><p>Deterministic checks on this simulation.</p></section>}
      <section><h2>Forecast versus actual</h2>{months.filter(m=>m.month>run.basis.month && comparison.rows.some(r=>r.month===m.month)).length===0?<p>Add a later month in Records to compare what happened with this estimate.</p>:
        months.filter(m=>m.month>run.basis.month && comparison.rows.some(r=>r.month===m.month)).map(m=>{const r=comparison.rows.find(row=>row.month===m.month);
          const actual=Number(m.activeIncome)+Number(m.passiveIncome)-Number(m.moneySpent)-Number(m.emiMonthly)-Number(m.miscellaneousCharges);
          const expected=r.income-r.spending-r.fees-r.existing_emi-r.installment;
          return <p key={m.month}>{formatMonthLabel(m.month)} · Observed surplus {currency(actual)} · Expected {currency(expected)} · Difference {currency(actual-expected)}. Income difference {currency(Number(m.activeIncome)+Number(m.passiveIncome)-r.income)}; remaining difference is outflow.</p>;})}</section>
      <details><summary>Monthly calculation and assumptions</summary><p>Fixed income and spending in INR. The car becomes an asset. Principal reduces debt; interest reduces wealth. Cash is allocated to the house above the protected reserve. The house date is the first month the deposit stays fully funded for the remaining projection. It assumes the funds have not yet been spent. Purchase happens before monthly income. Annual depreciation is applied monthly to remaining vehicle value. Other assets are held constant.</p>
        <p>Ledger {run.basis.month} · Version {res.version} · Revision {run.ledger_revision.slice(0,12)}</p><div className="decision-scroll" role="region" aria-label="Monthly cash flows" tabIndex={0}><table><thead><tr>{['Month','Opening cash','Income','Living + fees','Current loan payment','Deposit','Car principal','Car interest','Investments added','Closing cash','Net worth'].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{comparison.rows.map(r=><tr key={r.month}><td>{r.month}</td>{[r.opening_cash,r.income,r.spending+r.fees,r.existing_emi,r.deposit,r.principal,r.interest,r.contribution,r.cash,r.net_worth].map((v,i)=><td key={i}>{currency(v)}</td>)}</tr>)}</tbody></table></div></details>
    </>}
    {editing && <section><h2 ref={heading} tabIndex={-1}>Check these amounts before calculating</h2>{question && <blockquote>{question}</blockquote>}
      {basis?<><p className="decision-basis">{formatMonthLabel(basis.month)} · Income {currency(basis.income)} · Living costs and fees {currency(basis.spending+basis.fees)} · Current loan payment {currency(basis.emi)} · Debt {currency(basis.debt)}</p>
      <form onSubmit={calculate} aria-busy={busy}>{groups.map(([title,fields])=><fieldset key={title} disabled={busy}><legend>{title}</legend><p>{sectionHelp[fields[0][0]]}</p><div className="decision-fields">{fields.map(([id,label])=>
        <label key={id}>{label}<input required type="number" min={integerFields.has(id) && id !== 'loss_months' ? 1 : id === 'goal' ? 0.01 : 0}
          max={integerFields.has(id) ? 120 : rates.has(id) ? 100 : id === 'deposit' && form.price !== '' ? form.price : 1e9}
          step={integerFields.has(id) ? 1 : rates.has(id) ? 0.0001 : 0.01} value={form[id]} onChange={e=>setForm({...form,[id]:e.target.value})}/></label>)}</div></fieldset>)}
        <p>{personal?'Saving creates a new version using the latest record.':'Try the example as it is or change any amount. Results stay in this tab.'}</p>
        <button type="submit" disabled={busy}>{busy?'Calculating…':'Confirm and calculate'}</button></form></>:<p>Add your first month in <Link to="/records">Records</Link> to start.</p>}</section>}
    {historyError && <p role="status">Saved decisions could not be listed. <button onClick={() => setHistoryRetry(n => n + 1)}>Retry history</button></p>}
    {history.length>0 && <details><summary>Saved decisions ({history.length})</summary>{history.map(h=><p key={h.id}><Link to={historyLink(h.id)}>{new Date(h.created_at).toLocaleString()} · {h.id.slice(0,8)}</Link></p>)}</details>}
  </div>;
}

