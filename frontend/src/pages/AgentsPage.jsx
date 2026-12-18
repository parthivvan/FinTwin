import { renderInlineSpans } from '../components/inlineSpans';
import LedgerStart from '../components/LedgerStart';
import { useMemo, useState, useEffect, useCallback } from 'react';
import FinancialHealthGauge from '../components/FinancialHealthGauge';
import { evaluateLocalAgents } from '../lib/twinEngine';
import { fetchAgentsCollaborationAPI } from '../api';
import { usePageTitle } from '../lib/hooks';
import { ensureRupees } from '../lib/format';
import {
  RefreshCw,
  Cpu,
  ChevronDown,
  ChevronUp,
  Layers,
  TrendingDown,
  TrendingUp,
  Shield,
  Target,
  Lightbulb,
} from 'lucide-react';

function AgentIcon({ id, size = 20 }) {
  switch (id) {
    case 'spending': return <TrendingDown size={size} />;
    case 'investment': return <TrendingUp size={size} />;
    case 'risk': return <Shield size={size} />;
    case 'goal': return <Target size={size} />;
    default: return <Cpu size={size} />;
  }
}

function currency(val) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val);
}

export default function AgentsPage({
  profile,
  months = [],
  backendOnline,
  user,
}) {
  const canReview = backendOnline && !user?.isDemo;
  usePageTitle('Multi-Agent Intelligence - FinTwinAI');

  const [auditError, setAuditError] = useState(false);
  const [liveConsensus, setLiveConsensus] = useState(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [showDebateTrail, setShowDebateTrail] = useState(false);
  const [auditTimestamp, setAuditTimestamp] = useState(null);

  const localAgents = useMemo(() => {
    return evaluateLocalAgents(profile, months).map(agent => {
      const needsIncome = !profile?.income && agent.id !== 'goal';
      const needsCredit = agent.id === 'risk' && !profile?.creditScore;
      if (!needsIncome && !needsCredit) return agent;
      const missing = [needsIncome && 'income', needsCredit && 'a credit score'].filter(Boolean).join(' and ');
      return {
        ...agent, score: null, status: 'Incomplete', headline: 'Unavailable',
        analysis: 'The latest month has no recorded ' + (needsIncome ? 'income.' : 'credit score.'),
        recommendation: 'Add ' + missing + ' in Records to see this estimate.',
      };
    });
  }, [profile, months]);

  const handleRunAudit = useCallback(async () => {
    if (!months || months.length === 0) return;
    setAuditError(false);
    setLoadingLive(true);
    try {
      const res = await fetchAgentsCollaborationAPI(months, 'Analyze holistic twin health and cross-agent alignment', 4);
      if (res && res.agents) {
        setLiveConsensus(res);
        setAuditTimestamp(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      }
    } catch (err) {
      setAuditError(true);
      console.warn('Live multi-agent audit fallback to local twin:', err);
    } finally {
      setLoadingLive(false);
    }
  }, [months]);

  useEffect(() => {
    if (canReview && months.length > 0) {
      handleRunAudit();
    }
  }, [canReview, months.length, handleRunAudit]);

  // Overall financial health score
  const healthScore = useMemo(() => {
    if (!profile?.income || !profile.creditScore) return null;
    const income = profile.income;
    const savings = Math.max(0, profile?.savings || 0);
    const savingsRate = Math.min(1, savings / income);
    const emi = profile?.emi || 0;
    const dti = Math.min(1, emi / income);
    const credit = Math.min(900, Math.max(300, profile.creditScore));

    // Weighted composite score: 35% Credit, 40% Savings Rate, 25% Debt headroom
    const creditPart = ((credit - 300) / 600) * 35;
    const savingsPart = Math.min(1, savingsRate / 0.35) * 40;
    const debtPart = Math.max(0, 1 - dti / 0.5) * 25;

    return Math.round(creditPart + savingsPart + debtPart);
  }, [profile]);

  const percentage = value => profile?.income > 0
    ? ((value / profile.income) * 100).toFixed(1) + '%'
    : 'Unavailable';

  // Augment agents with live backend signals if present
  const mergedAgents = useMemo(() => {
    if (!liveConsensus?.agents) return localAgents;

    return localAgents.map((agent) => {
      const backendData = liveConsensus.agents[agent.id];
      if (!backendData) return agent;

      return {
        ...agent,
        liveSignal: backendData.signal ? ensureRupees(backendData.signal) : agent.recommendation,
        liveMetric: backendData.metric !== undefined ? backendData.metric : null,
        isLive: true,
      };
    });
  }, [localAgents, liveConsensus]);

  const debateLog = liveConsensus?.collaboration_log || [];

  if (!months.length) return <LedgerStart page="agents-page" title="Specialists" description="Add a month of income and spending to review your savings, debt and goals." />;
  return (
    <div className="page-container agents-page">
      {/* Header Banner */}
      <div className="page-header-banner animate-in" style={{ '--delay': '0ms' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--m)' }}>
          <div>
            <div className="header-eyebrow">
              <span>Financial review</span>
              <span className={`status-pill ${canReview ? 'verified' : ''}`} style={{ marginLeft: 'var(--s)' }}>
                {liveConsensus ? 'Review complete' : user?.isDemo ? 'Demo · Local calculation' : 'Local calculation'}
              </span>
            </div>
            <h1 className="page-title">Specialists</h1>
            <p className="page-subtitle">
              Review the calculations behind your spending, investments, debt and savings goals.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--control-gap)' }}>
            {auditTimestamp && (
              <span style={{ fontSize: 'var(--tiny)', color: 'var(--text-muted)' }}>
                Audited at {auditTimestamp}
              </span>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunAudit}
              disabled={loadingLive || !canReview}
              title={user?.isDemo ? 'Sign in with your own records for a live review' : backendOnline ? 'Review your latest records' : 'Backend is currently offline'}
              style={{ display: 'flex', alignItems: 'center', gap: 'var(--s)' }}
            >
              <RefreshCw size={14} className={loadingLive ? 'spin-animation' : ''} />
              <span>{loadingLive ? 'Reviewing records…' : 'Refresh review'}</span>
            </button>
          </div>
        </div>
      </div>

      {auditError && <p role="alert">Live review failed. The figures below have not been refreshed. Select Refresh review to retry.</p>}
      {/* Explainable AI Consensus Panel */}
      <div className="panel consensus-panel">
        <div className="consensus-header">
          <div className="consensus-icon"><Layers size={20} /></div>
          <div>
            <h3>Combined assessment</h3>
            <p>
              {liveConsensus?.final_answer
                ? 'Based on the latest review of your records.'
                : 'Based on the latest month on this device.'}
            </p>
          </div>
        </div>

        <div className="consensus-content">
          {liveConsensus?.final_answer ? (
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65, fontSize: 'var(--body)' }}>
              {renderInlineSpans(ensureRupees(liveConsensus.final_answer))}
            </div>
          ) : (
            <p>
              Monthly income <strong>{currency(profile.income)}</strong> and spending{' '}
              <strong>{currency(profile.outflow)}</strong> leave a {profile.savings < 0 ? 'shortfall' : 'balance'} of{' '}
              <strong>{currency(Math.abs(profile.savings))}</strong>.
            </p>
          )}

          <p>Spending includes loan payments. {profile.income > 0 ? 'Together, costs used ' + percentage(profile.outflow) + ' of income.' : 'Without income above zero, there’s no percentage to show.'}</p>
        </div>
      </div>
      {/* Top Overview: Composite Health Gauge & Key Ratios */}
      <div className="agents-top-grid">
        <div className="panel gauge-hero-panel">
          {profile.income > 0 && profile.creditScore > 0 ? <FinancialHealthGauge
            score={healthScore}
            size={220}
            strokeWidth={16}
            label="Estimated financial health"
          /> : <p>Add income and a credit score to your record to see the health estimate.</p>}
        </div>

        <div className="panel key-ratios-panel">
          <h3 className="panel-title">Your month in numbers</h3>
          <p className="panel-subtitle">The score out of 100 combines savings, loan payments and credit history. It’s a FinTwinAI estimate, separate from your credit score.</p>

          <div className="ratios-grid">
            <div className="ratio-box">
              <span className="ratio-label">Savings Rate</span>
              <strong className={`ratio-val ${!profile.income ? '' : profile.savings > profile.income * 0.2 ? 'good' : 'warn'}`}>
                {percentage(profile.savings)}
              </strong>
              <small className="ratio-bench">App reference: above 20%</small>
            </div>

            <div className="ratio-box">
              <span className="ratio-label">Income used for loan payments</span>
              <strong className={`ratio-val ${!profile.income ? '' : profile.emi < profile.income * 0.35 ? 'good' : 'alert'}`}>
                {percentage(profile.emi)}
              </strong>
              <small className="ratio-bench">App reference: below 35%</small>
            </div>

            <div className="ratio-box">
              <span className="ratio-label">Credit score</span>
              <strong className="ratio-val">{profile?.creditScore || 'Unknown'}</strong>
              <small className="ratio-bench">App reference: above 750</small>
            </div>

            <div className="ratio-box">
              <span className="ratio-label">{profile.savings < 0 ? 'Monthly Shortfall' : 'Money left'}</span>
              <strong className={profile.savings < 0 ? "ratio-val alert" : "ratio-val good"}>{currency(Math.abs(profile.savings))}</strong>
              <small className="ratio-bench">Income minus spending</small>
            </div>
          </div>
        </div>
      </div>

      {/* Optional: Live Supervisor & Agent Debate Trail Accordion */}
      {debateLog.length > 0 && (
        <div className="panel animate-in" style={{ padding: 'var(--m) var(--ml)', background: 'var(--bg-surface)' }}>
          <div
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--control-gap)' }}>
              <Cpu size={18} color="var(--color-lavender)" />
              <div>
                <h4 style={{ margin: 0, fontSize: 'var(--body)', fontWeight: 700 }}>
                  Specialist review ({debateLog.length} steps)
                </h4>
                <span style={{ fontSize: 'var(--tiny)', color: 'var(--text-muted)' }}>
                  See what each specialist checked.
                </span>
              </div>
            </div>
            <button type="button" aria-expanded={showDebateTrail} onClick={() => setShowDebateTrail(!showDebateTrail)} className="btn btn-secondary" style={{ padding: 'var(--u) var(--control-gap)', fontSize: 'var(--tiny)' }}>
              {showDebateTrail ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span style={{ marginLeft: 'var(--u)' }}>{showDebateTrail ? 'Collapse' : 'View steps'}</span>
            </button>
          </div>

          {showDebateTrail && (
            <div style={{ marginTop: 'var(--m)', display: 'flex', flexDirection: 'column', gap: 'var(--s)' }}>
              {debateLog.map((step, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 'var(--sm)',
                    padding: 'var(--s) var(--sm)',
                    background: 'var(--bg-surface-hover)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 'var(--caption)',
                  }}
                >
                  <span
                    style={{
                      textTransform: 'uppercase',
                      fontSize: 'var(--microtype)',
                      fontWeight: 700,
                      padding: 'var(--micro) var(--compact)',
                      borderRadius: 'var(--corner)',
                      background: step.sender === 'supervisor' ? 'var(--color-lavender-light)' : 'var(--accent-soft)',
                      color: step.sender === 'supervisor' ? 'var(--accent)' : 'var(--muted)',
                      flexShrink: 0,
                    }}
                  >
                    {step.sender || 'Agent'}
                  </span>
                  <span style={{ color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {renderInlineSpans(ensureRupees(step.content))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4 Multi-Agent Cards Grid */}
      <div className="agents-cards-grid">
        {mergedAgents.map((agent, i) => (
          <div
            key={agent.id}
            className="agent-detail-card animate-in"
            style={{ '--agent-color': agent.color, '--delay': `${120 + i * 60}ms` }}
          >
            <div className="agent-card-header">
              <div className="agent-icon-wrap"><AgentIcon id={agent.id} /></div>
              <div className="agent-title-col">
                <h3 className="agent-name">{{ spending: 'Spending', risk: 'Debt and risk', investment: 'Savings and investments', goal: 'Goals' }[agent.id] || agent.name}</h3>
                <span className="agent-headline">{agent.headline}</span>
              </div>
              {agent.score != null && <div className="agent-score-badge">
                <span className="score-number">{agent.score}</span>
                <span className="score-sub">Score</span>
              </div>}
            </div>

            <div className="agent-status-pill-wrap">
              <span className="agent-status-pill">{agent.status}</span>
              {agent.isLive && (
                <span className="status-pill verified" style={{ fontSize: 'var(--microtype)', padding: 'var(--hair-space) var(--compact)' }}>
                  Latest review
                </span>
              )}
            </div>

            <details><summary>See the review</summary>
            <div className="agent-analysis-body">
              <h4>What this means</h4>
              <p>{agent.analysis}</p>
            </div>

            <div className="agent-rec-box">
              <div className="rec-header">
                <span className="rec-bulb"><Lightbulb size={16} /></span>
                <strong>What to consider</strong>
              </div>
              <p>{renderInlineSpans(agent.liveSignal || agent.recommendation)}</p>
            </div>
            </details>
          </div>
        ))}
      </div>

    </div>
  );
}
