import { selection } from '../lib/savingsComparison';
import { Target as TargetIcon } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Home,
  LayoutDashboard,
  MessageCircle,
  Zap,
  FileText,
  Users,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  User as UserIcon,
  Settings as SettingsIcon,
  ChevronDown,
  Database,
} from 'lucide-react';

const links = [
  ['/', 'Home', Home],
  ['/dashboard', 'Dashboard', LayoutDashboard],
  ['/records', 'Records', FileText],
  ['/chat', 'Coach', MessageCircle],
  ['/scenarios', 'Scenarios', Zap],
  ['/decision', 'Decision Lab', TargetIcon],
  ['/agents', 'Specialists', Users],
];
export default function Navbar({ horizon, user, setUser, theme, toggleTheme, isSeeded, backendOnline }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [menu, setMenu] = useState('');
  const guide = useRef(null);
  const header = useRef(null);
  const trigger = useRef(null);
  const workspace = links.slice(1).some(([url]) => url === pathname);
  useEffect(() => {
    const small = window.matchMedia('(max-width: 1050px)');
    const close = () => setMenu('');
    small.addEventListener('change', close);
    return () => small.removeEventListener('change', close);
  }, []);
  const dark = theme === 'dark';
  useEffect(() => {
    setMenu('');
    window.scrollTo?.(0, 0);
  }, [pathname, horizon]);
  useEffect(() => {
    const dismiss = (e) => {
      if (e.key === 'Escape' && menu) {
        setMenu('');
        trigger.current?.focus();
      } else if (!header.current?.contains(e.target)) setMenu('');
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [menu]);
  const go = (url) => {
    setMenu('');
    if (horizon && ['/', '/dashboard', '/scenarios'].includes(url)) {
      const params = new URLSearchParams(search);
      const { scenario, horizon: term, model } = selection(params);
      const query = new URLSearchParams({ scenario, horizon: term });
      if (model !== 'xgboost') query.set('model', model);
      if (params.get('preview') === 'demo') query.set('preview', 'demo');
      navigate(url + '?' + query);
    } else navigate(url);
  };
  const toggle = (name, event) => {
    if (!menu || !event.currentTarget.closest('.bank-popup')) trigger.current = event.currentTarget;
    setMenu(menu === name ? '' : name);
  };
  useEffect(() => {
    if (menu) Array.from(header.current?.querySelectorAll('.bank-popup button') || []).find(button => button.getClientRects().length)?.focus({ preventScroll: true });
  }, [menu]);
  const item = ([url, label, Icon]) => (
    <button
      key={url}
      aria-current={url === pathname ? 'page' : undefined}
      title={label}
      aria-label={label}
      onClick={() => go(url)}
    >
      <Icon size={19} />
      <span>{label}</span>
    </button>
  );
  const accountMenu = user && menu === 'user' && (
    <div className="bank-popup">
      <strong>{user.name}</strong>
      <small>{user.email}</small>
      {isSeeded && (
        <small>
          <Database size={14} /> Example data
        </small>
      )}
      <button onClick={() => go('/records')}>
        <UserIcon size={17} />
        Profile &amp; records
      </button>
      <button onClick={() => go('/decision')}>
        <SettingsIcon size={17} />
        Decision assumptions
      </button>
      <button
        onClick={() => {
          localStorage.removeItem('fintwinai:token');
          setUser(null);
          go('/');
        }}
      >
        <LogOut size={17} />
        Sign out
      </button>
    </div>
  );
  const themeButton = (
    <button onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <Sun size={20} /> : <Moon size={19} />}
    </button>
  );

  const primary = links.slice(1, 6);
  return (
    <header ref={header} className="bank-header app-top">
      <div className="bank-bar">
        <button className="wordmark" onClick={() => go('/')} aria-label="FinTwinAI - home">
          <img src="/horizon/horizon-mark.svg" alt="" width="38" height="38" />
          FinTwin<span>AI</span>
        </button>

        <nav className="top-pages" aria-label="Main">{primary.map(item)}</nav>
        <button className="top-more" aria-current={pathname === '/agents' ? 'true' : undefined} aria-expanded={menu === 'nav'} onClick={e => toggle('nav', e)}>
          More <ChevronDown size={16} />
        </button>
        <div className="bank-actions">
          {workspace && (
            <span className="mode-label">
              {isSeeded ? 'Demo data' : backendOnline ? 'Connected' : 'Local Twin'}
            </span>
          )}
          {themeButton}
          {user ? (
            <button
              aria-label="User account menu"
              aria-expanded={menu === 'user'}
              onClick={(event) => toggle('user', event)}
            >
              <b>{user.name?.[0]?.toUpperCase() || 'U'}</b>
              <ChevronDown size={15} />
            </button>
          ) : (
            <button className="bank-sign" onClick={() => go('/login')}>
              Sign In
            </button>
          )}

          <button className="top-menu" aria-label="Navigation" aria-expanded={menu === 'nav'} onClick={e => toggle('nav', e)}>
            {menu === 'nav' ? <X size={20}/> : <Menu size={20}/>}
          </button>
        </div>
        {menu === 'nav' && <nav className="bank-popup" aria-label="More pages">
          <div className="small-pages">{primary.map(item)}</div>
          {item(links[6])}
          {horizon && <button onClick={() => {
            setMenu('');
            trigger.current?.focus();
            document.getElementById('hz-how')?.showModal();
          }}>How it works</button>}
          <button onClick={() => {
            setMenu('');
            trigger.current?.focus();
            guide.current.showModal();
          }}>Getting started</button>
          <button onClick={() => go('/privacy')}>Privacy policy</button>
          <button onClick={() => go('/terms')}>Terms of service</button>
          {workspace && <small>{isSeeded ? 'Demo data' : backendOnline ? 'Connected' : 'Local Twin'}</small>}
        </nav>}
        {accountMenu}
      </div>
      <dialog className="money-guide" ref={guide} aria-labelledby="guide-heading">
        <form method="dialog"><button>Close</button></form>
        <h2 id="guide-heading">Getting started</h2>
        <p>Start in Records with one month of income and spending. Dashboard shows what’s left. Ask Coach about those numbers or compare a change in Scenarios.</p>
        <p>For a specific car price and loan, use Decision Lab. Open Specialists for a review of your records.</p>
        <h3>Money terms</h3>
        {[
          ['Savings rate', 'The share of income left after spending and loan payments. A negative rate means more went out than came in.'],
          ['Loan payment (EMI)', 'The amount you pay each month toward a loan. The loan balance is how much you still owe.'],
          ['Share used for loans', 'Your monthly loan payments divided by your monthly income, shown as a percentage. This is the debt-to-income ratio.'],
          ['Annual percentage rate (APR)', 'A yearly rate for borrowing money. In Decision Lab, type 9 for 9%.'],
          ['Credit score', 'A number lenders use to assess borrowing history. If you don’t know it, leave it blank in Records.'],
          ['Forecast', 'An estimate of what might happen based on the numbers and assumptions shown. Actual amounts can change.'],
        ].map(([term, meaning]) => <details key={term}><summary>{term}</summary><p>{meaning}</p></details>)}
      </dialog>
    </header>
  );
}
