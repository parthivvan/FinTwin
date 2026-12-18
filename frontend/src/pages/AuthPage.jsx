import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginUser, registerUser } from '../api';
import { usePageTitle } from '../lib/hooks';
import { Eye, EyeOff, ArrowRight } from 'lucide-react';

import CashFlow from '../components/CashFlow';
import { buildProfile } from '../lib/twinEngine';
import './Account.css';

export default function AuthPage({ _user, setUser, setMonths, demoMonths }) {
  const navigate = useNavigate();
  const [authMode, setAuthMode] = useState('login');
  const [visible, setVisible] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const isLogin = authMode === 'login';
  usePageTitle((isLogin ? 'Sign in' : authMode === 'register' ? 'Create account' : 'Forgot password') + ' | FinTwinAI');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);

    try {
      if (isLogin) {
        const data = await loginUser(form.email, form.password);
        localStorage.setItem('fintwinai:token', data.access_token);
        setUser({ name: form.email.split('@')[0], email: form.email });
      } else {
        const data = await registerUser(form.email, form.name.trim(), form.password);
        localStorage.setItem('fintwinai:token', data.access_token);
        setUser({ name: form.name.trim(), email: form.email });
      }
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Authentication failed. Please verify credentials or use the demo.');
    } finally {
      setLoading(false);
    }
  };

  const handleFastTrackDemo = () => {
    setUser({ name: 'Demo household', email: 'judge@projectexpo.ai', isDemo: true });
    localStorage.setItem('fintwinai:token', 'demo-token');
    setMonths(demoMonths.map((item) => ({ ...item, id: `${item.month}-${Math.random()}` })));
    navigate('/dashboard');
  };

  const recovery = authMode === 'recovery';
  const change = (mode) => {
    setAuthMode(mode);
    setError('');
    setVisible(false);
    setForm((current) => ({ ...current, password: '' }));
  };
  return (
    <div className="account-view">
      <aside className="account-example night">
        <p>DEMO HOUSEHOLD</p>
        <h2>Where did your income go?</h2>
        <CashFlow months={demoMonths} profile={buildProfile(demoMonths)} />
        <button type="button" disabled={loading} onClick={handleFastTrackDemo}>
          Explore six months of demo data <ArrowRight size={18} />
        </button>
      </aside>
      <section className="account-panel">
        <h1>{recovery ? 'Forgot password?' : isLogin ? 'Welcome back' : 'Create your account'}</h1>
        {recovery ? (
          <>
            <p>
              Password reset is unavailable in this version. Check your browser’s saved passwords for this site, or
              contact the person who manages your FinTwinAI account.
            </p>
            <button className="ft-primary" autoFocus onClick={() => change('login')}>
              Back to sign in
            </button>
          </>
        ) : (
          <>
            <p>{isLogin ? 'New here? Create an account for your records or try the demo without signing in.' : 'Use your email and choose a password to save your records.'}</p>
            <div className="account-modes">
              <button disabled={loading} aria-pressed={isLogin} onClick={() => change('login')}>
                Sign in
              </button>
              <button disabled={loading} aria-pressed={!isLogin} onClick={() => change('register')}>
                Create Account
              </button>
            </div>
            <form className="auth-form-body" onSubmit={handleSubmit}>
              {!isLogin && (
                <div className="auth-input-group">
                  <label htmlFor="auth-name">Full Name</label>
                  <input
                    title="Enter your name using at least one non-space character" id="auth-name" pattern=".*\S.*"
                    readOnly={loading} autoComplete="name"
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Alex Morgan"
                    required
                  />
                </div>
              )}

              <div className="auth-input-group">
                <label htmlFor="auth-email">Email Address</label>
                <input
                  id="auth-email"
                  readOnly={loading} autoComplete="email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="alex@example.com"
                  required
                />
              </div>

              <div className="auth-input-group">
                <label htmlFor="auth-password">Password</label>
                <div className="password-field">
                  <input
                    id="auth-password"
                    type={visible ? 'text' : 'password'}
                    readOnly={loading} autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="••••••••••••"
                    required
                  />
                  <button
                    type="button"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="auth-error-banner">
                  {error}
                </div>
              )}

              <button type="submit" className="vibrant-btn-primary full-width" disabled={loading}>
                <span>
                  {loading ? 'Please wait…' : isLogin ? 'Sign in →' : 'Create account →'}
                </span>
              </button>

              {isLogin && (
                <button disabled={loading} className="forgot" type="button" onClick={() => change('recovery')}>
                  Forgot password?
                </button>
              )}
            </form>
          </>
        )}
      </section>
    </div>
  );
}
