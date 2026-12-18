import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { usePageTitle } from '../lib/hooks';
import './PolicyLayout.css';

export default function PolicyLayout({ title, icon: Icon, contents, children }) {
  const navigate = useNavigate();
  const location = useLocation();
  usePageTitle(title + ' | FinTwinAI');
  useEffect(() => {
    if (!location.hash) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById(location.hash.slice(1));
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [location.hash, location.key]);

  return (
    <article className="policy">
      <button
        type="button"
        className="policy-back"
        onClick={() => (location.key === 'default' ? navigate('/') : navigate(-1))}
      >
        <ArrowLeft size={18} aria-hidden="true" /> {location.key === 'default' ? 'Home' : 'Back'}
      </button>
      <header className="policy-head">
        <Icon size={30} aria-hidden="true" />
        <h1>{title}</h1>
        <p>Effective March 2025 · Version 1.0</p>
      </header>
      <div className="policy-body">
        <nav aria-label="Contents">
          <strong>Jump to a section</strong>
          {contents.map((label, i) => (
            <a
              key={label}
              href={'#topic-' + (i + 1)}
              onClick={(event) => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                navigate(event.currentTarget.hash, { replace: true });
              }}
            >
              {label}
            </a>
          ))}
          {location.pathname === '/privacy' ? (
            <Link to="/terms">Terms of service</Link>
          ) : (
            <Link to="/privacy">Privacy policy</Link>
          )}
        </nav>
        <div className="policy-text">{children}</div>
      </div>
    </article>
  );
}
