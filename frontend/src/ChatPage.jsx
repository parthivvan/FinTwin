import { renderInlineSpans } from './components/inlineSpans';
import { compactINR } from './lib/chartFormat';
import AllocationChart from './components/AllocationChart';
import useReducedMotion from './lib/useReducedMotion';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './ChatPage.css';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Bot, User, Search, Sparkles, Clock, Send, Square, RotateCcw,
  TrendingUp, TrendingDown, Landmark, BarChart3, LineChart as LineChartIcon,
  PieChart as PieChartIcon, Check, Copy, PanelLeftOpen,
  Trash2, ArrowRight, ChevronDown, ChevronUp, X, Compass, Download,
  ShieldCheck, Cpu, Calculator, Edit2, Plus, AlertTriangle,
  Paperclip, Info, Share2, Wallet, CreditCard, Target,
  MessageSquare, ArrowDown, ArrowUpRight, Scale, Globe, MoreVertical,
  FileText, List, ThumbsUp, ThumbsDown,
} from 'lucide-react';
import { ensureRupees, currency } from './lib/format';
import { useFinTwin } from './store/FinTwinContext';

/* eslint-disable react-refresh/only-export-components */

/* ========================================================================
   PUBLIC EXPORTS (kept so other pages that import them keep working)
   ======================================================================== */
export const graphViews = [
  { id: 'expense', label: 'Expenses', color: 'var(--other)', icon: TrendingDown },
  { id: 'income', label: 'Inflows', color: 'var(--success)', icon: TrendingUp },
  { id: 'savings', label: 'Surplus', color: 'var(--chart-blue)', icon: Landmark },
  { id: 'netWorth', label: 'Net Worth', color: 'var(--fourth)', icon: Sparkles },
];

export const spanOptions = [6, 12, 24, 36, 60];

export const quickQueryPresets = [
  { label: 'Inflation Shock', query: 'What happens to my surplus if inflation spikes to 8%?' },
  { label: 'Car payment', query: 'Can I afford a ₹15 Lakh car loan with my current surplus?' },
  { label: 'Emergency Runway', query: 'How many months of runway do I have in my emergency fund?' },
  { label: 'Monthly investing', query: 'Calculate 10-year wealth if I invest ₹15,000 monthly in index SIP.' },
];

const stripListIndex = (s) => s.replace(/^\d+[.)]\s*/, '').trim();

export function formatMathStep(step) {
  if (typeof step !== 'string') return { badge: 'Step', val: String(step) };

  const colon = step.indexOf(':');
  if (colon !== -1) {
    return { badge: stripListIndex(step.slice(0, colon)) || 'Calculation', val: step.slice(colon + 1).trim() };
  }

  const arrow = step.match(/->|→/);
  if (arrow && arrow.index !== undefined) {
    return {
      badge: stripListIndex(step.slice(0, arrow.index)) || 'Result',
      val: `→ ${step.slice(arrow.index + arrow[0].length).trim()}`,
    };
  }

  const approx = step.match(/≈|~/);
  if (approx && approx.index !== undefined) {
    return {
      badge: stripListIndex(step.slice(0, approx.index)) || 'Estimate',
      val: `≈ ${step.slice(approx.index + approx[0].length).trim()}`,
    };
  }

  const eq = step.lastIndexOf('=');
  if (eq !== -1) {
    return { badge: stripListIndex(step.slice(0, eq)) || 'Formula', val: `= ${step.slice(eq + 1).trim()}` };
  }

  return { badge: 'Step', val: step };
}

/* ========================================================================
   CONSTANTS
   ======================================================================== */
const STORAGE = {
  hideLeft: 'fintwin:hide_left',
  hideRight: 'fintwin:hide_right',
  rail: 'fintwin:history_rail',
  feedback: 'fintwin:chat_feedback',
};

const PANELS = {
  history: { key: 'fintwin:chat_history_width', min: 220, max: 420, fallback: 260 },
  telemetry: { key: 'fintwin:chat_telemetry_width', min: 280, max: 460, fallback: 330 },
};

const MOBILE_QUERY = '(max-width: 1024px)';
const MAX_QUESTION = 500;
const RESEARCH_MARKER = 'Include current market context where relevant.';
const NO_DATA = 'No data';

// Colour-tone thresholds for the KPI cards. Tune these to your own policy.
const DTI_LIMITS = { good: 40, warn: 50 }; // percent, lower is better
const CREDIT_LIMITS = { good: 750, warn: 650 }; // CIBIL, higher is better


const DEFAULT_PROMPTS = [
  { text: 'How much might I spend next month?' },
  { text: 'Can I afford a car loan?' },
  { text: 'What share of my pay goes to loans?' },
  { text: 'How much could I earn next month?' },
];

const AGENTS = [
  { id: 'spending', name: 'Spending', Icon: Wallet, metricLabel: 'Pressure', desc: 'Checks where your money goes and how your spending changes.' },
  { id: 'investment', name: 'Investment', Icon: CreditCard, metricLabel: 'Compounding', desc: 'Looks at how regular investments could grow.' },
  { id: 'risk', name: 'Risk', Icon: ShieldCheck, metricLabel: 'Resilience', desc: 'Checks loan payments and how long your savings could last.' },
  { id: 'goal', name: 'Goal', Icon: Target, metricLabel: 'Horizon', desc: 'Checks how much you need to save to reach a goal.' },
];

const chartLabel = { Expenses: 'Expenses', Inflows: 'Income', Surplus: 'Money left', 'Net worth': 'Running total' };
const TELEMETRY_TABS = ['Expenses', 'Inflows', 'Surplus', 'Net worth'];
const METRIC_TO_TAB = {
  expense: 'Expenses',
  income: 'Inflows',
  savings: 'Surplus',
  netWorth: 'Net worth',
};
const TAB_TO_METRIC = {
  Expenses: 'expense',
  Inflows: 'income',
  Surplus: 'savings',
  'Net worth': 'netWorth',
};
const CHART_TYPES = [
  { id: 'bar', label: 'Bars', Icon: BarChart3 },
  { id: 'line', label: 'Line', Icon: LineChartIcon },
  { id: 'pie', label: 'Pie', Icon: PieChartIcon },
];

const KPI_CLASSES = {
  command: { card: 'command-kpi-card', top: 'command-kpi-label-row', value: 'command-kpi-metric-val', note: 'command-kpi-delta-tag' },
  telemetry: { card: 'telemetry-kpi-quad-card', top: 'telemetry-kpi-quad-top', value: 'telemetry-kpi-quad-val', note: 'telemetry-kpi-quad-sub' },
};



/* ========================================================================
   GENERIC HELPERS AND HOOKS
   ======================================================================== */
function readStored(key, fallback, validate) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw);
    return validate && !validate(parsed) ? fallback : parsed;
  } catch {
    return fallback;
  }
}

/** useState that mirrors to localStorage. Same keys and JSON format as before. */
function usePersistentState(key, fallback, validate) {
  const [value, setValue] = useState(() =>
    readStored(key, typeof fallback === 'function' ? fallback() : fallback, validate));
  const update = useCallback((next) => {
    setValue((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try { localStorage.setItem(key, JSON.stringify(resolved)); } catch { /* in-memory only */ }
      return resolved;
    });
  }, [key]);
  return [value, update];
}

function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setMatches(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

/** A value that resets to null after `duration` ms. Cleans up its timer. */
function useTransient(duration = 2000) {
  const [value, setValue] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = useCallback((next) => {
    clearTimeout(timer.current);
    setValue(next);
    timer.current = setTimeout(() => setValue(null), duration);
  }, [duration]);
  return [value, flash];
}

function usePanelWidth({ key, min, max, fallback }) {
  const [width, setWidth] = useState(() => {
    const stored = Number(readStored(key, NaN));
    return stored >= min && stored <= max ? stored : fallback;
  });
  const set = useCallback((v) => {
    const next = Math.max(min, Math.min(max, Math.round(v)));
    setWidth(next);
    return next;
  }, [min, max]);
  const save = useCallback((v) => {
    try { localStorage.setItem(key, String(v)); } catch { /* in-memory only */ }
  }, [key]);
  return { width, set, save, min, max };
}

/** Pointer-capture drag plus keyboard resizing for a side panel. */
function usePanelResizer(panel, direction) {
  const drag = useRef(null);
  const { width, set, save, min, max } = panel;

  const end = () => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    save(d.current);
  };

  return {
    role: 'separator',
    'aria-orientation': 'vertical',
    'aria-valuemin': min,
    'aria-valuemax': max,
    'aria-valuenow': width,
    tabIndex: 0,
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      drag.current = { startX: e.clientX, start: width, current: width };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d) return;
      d.current = set(d.start + (e.clientX - d.startX) * direction);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e) => {
      const step = e.shiftKey ? 48 : 12;
      let delta = 0;
      if (e.key === 'ArrowLeft') delta = -step * direction;
      else if (e.key === 'ArrowRight') delta = step * direction;
      if (!delta) return;
      e.preventDefault();
      save(set(width + delta));
    },
  };
}

async function copyText(text) {
  if (!text) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to the legacy path */ }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

const toNum = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const fmtMoney = (v) => (v === null ? NO_DATA : currency(v));



const relativeFormatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
function relativeTime(ts) {
  if (!ts) return '';
  const t = new Date(ts).getTime();
  if (Number.isNaN(t)) return '';
  const diff = (t - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return 'Just now';
  if (abs < 3600) return relativeFormatter.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return relativeFormatter.format(Math.round(diff / 3600), 'hour');
  return relativeFormatter.format(Math.round(diff / 86400), 'day');
}

const toneBelow = (value, limits) => {
  if (value === null) return '';
  if (value <= limits.good) return 'good';
  return value <= limits.warn ? 'warn' : 'alert';
};

const toneAbove = (value, limits) => {
  if (value === null) return '';
  if (value >= limits.good) return 'good';
  return value >= limits.warn ? 'warn' : 'alert';
};

const scenarioPath = (viz) =>
  `/scenarios?${new URLSearchParams({ scenario: viz.scenario, name: viz.scenario_label || viz.scenario })}`;

const confidencePct = (c) => (typeof c === 'number' && c > 0 ? Math.round(c <= 1 ? c * 100 : c) : null);

/* ========================================================================
   MARKDOWN RENDERING
   ======================================================================== */
export function parseMarkdownBlocks(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = ensureRupees(rawText).split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) { blocks.push({ type: 'spacer' }); i++; continue; }

    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || 'code';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) { codeLines.push(lines[i]); i++; }
      if (i < lines.length) i++;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    if (
      trimmed.startsWith('|') && trimmed.endsWith('|') &&
      i + 1 < lines.length && lines[i + 1].trim().startsWith('|') && lines[i + 1].includes('---')
    ) {
      const headers = trimmed.slice(1, -1).split('|').map((c) => c.trim());
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
        rows.push(lines[i].trim().slice(1, -1).split('|').map((c) => c.trim()));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s*/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      blocks.push({ type: `h${heading[1].length + 1}`, text: heading[2] });
      i++;
      continue;
    }

    if (/^[-*+]\s+/.test(trimmed)) {
      blocks.push({ type: 'bullet', text: trimmed.replace(/^[-*+]\s+/, '') });
      i++;
      continue;
    }

    const numbered = trimmed.match(/^(\d+)\.\s+(.+)$/);
    if (numbered) {
      blocks.push({ type: 'numbered', num: numbered[1], text: numbered[2] });
      i++;
      continue;
    }

    blocks.push({ type: 'p', text: line });
    i++;
  }

  return blocks;
}

export { renderInlineSpans };

function CodeBlock({ language, code }) {
  const [copied, flashCopied] = useTransient(2000);
  return (
    <div className="bubble-code-block-card">
      <div className="code-block-header">
        <span className="code-block-lang font-mono">{language || 'code'}</span>
        <button
          type="button"
          className="code-block-copy-btn"
          onClick={async () => { if (await copyText(code)) flashCopied(true); }}
          aria-label="Copy code"
        >
          {copied ? <Check size={11} color="var(--success)" /> : <Copy size={11} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="code-block-pre font-mono"><code>{code}</code></pre>
    </div>
  );
}

function MarkdownTable({ headers, rows, onNavigate }) {
  return (
    <div className="bubble-table-wrapper" role="region" aria-label="Table" tabIndex={0}>
      <table className="bubble-table">
        <thead>
          <tr>{headers.map((h, i) => <th key={i} scope="col">{renderInlineSpans(h, onNavigate)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>{row.map((cell, c) => <td key={c}>{renderInlineSpans(cell, onNavigate)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const FormattedMessageText = memo(function FormattedMessageText({ text, isStreaming, onNavigate }) {
  const blocks = useMemo(() => parseMarkdownBlocks(text), [text]);
  if (!text) return null;

  return (
    <div className="bubble-text-content">
      {blocks.map((block, idx) => {
        const inline = renderInlineSpans(block.text, onNavigate);
        switch (block.type) {
          case 'spacer': return <div key={idx} className="bubble-spacer" />;
          case 'code': return <CodeBlock key={idx} language={block.language} code={block.code} />;
          case 'table': return <MarkdownTable key={idx} headers={block.headers} rows={block.rows} onNavigate={onNavigate} />;
          case 'blockquote': return <blockquote key={idx} className="bubble-blockquote"><p>{inline}</p></blockquote>;
          case 'h2': return <h3 key={idx} className="bubble-markdown-h2">{inline}</h3>;
          case 'h3': return <h4 key={idx} className="bubble-markdown-h3">{inline}</h4>;
          case 'h4': return <h5 key={idx} className="bubble-markdown-h4">{inline}</h5>;
          case 'h5': return <h6 key={idx} className="bubble-markdown-h5">{inline}</h6>;
          case 'bullet':
            return (
              <div key={idx} className="bubble-bullet-row">
                <span className="bullet-indicator" aria-hidden="true">•</span>
                <span className="bullet-content">{inline}</span>
              </div>
            );
          case 'numbered':
            return (
              <div key={idx} className="bubble-numbered-row">
                <span className="numbered-indicator">{block.num}.</span>
                <span className="numbered-content">{inline}</span>
              </div>
            );
          default: return <p key={idx} className="bubble-paragraph">{inline}</p>;
        }
      })}
      {isStreaming && (
        <span className="streaming-cursor-pulse" role="status" aria-label="Generating response">
          <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
        </span>
      )}
    </div>
  );
});

/* ========================================================================
   CHARTS
   ======================================================================== */
function ChartTooltip({ active, payload, label, labelFor }) {
  if (!active || !payload?.length) return null;
  const heading = label !== undefined && label !== null ? (labelFor ? labelFor(label) : label) : payload[0].name;
  return (
    <div className="custom-glass-tooltip">
      <div className="tooltip-month">{heading}</div>
      {payload.map((item, i) => (
        <div key={i} className="tooltip-row">
          <span
            className="tooltip-indicator"
            style={{ backgroundColor: item.color || item.fill || item.payload?.color || item.payload?.fill || 'var(--accent)' }}
          />
          <span className="tooltip-name">{item.name || 'Value'}:</span>
          <span className="tooltip-value tabular-nums">{currency(item.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Shared grid, axes and tooltip so every cartesian chart on the page looks the same. */
function cartesianParts({ xKey = 'month', labelFor, showY = true, yWidth = 52 }) {
  return [
    <CartesianGrid key="grid" stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />,
    <XAxis
      key="x"
      dataKey={xKey}
      stroke="var(--text-muted)"
      tickLine={false}
      tick={{ fontSize: 'var(--microtype)', fill: 'var(--text-muted)' }}
      tickFormatter={labelFor}
      minTickGap={16}
    />,
    <YAxis
      key="y"
      stroke="var(--text-muted)"
      tickLine={false}
      tick={{ fontSize: 'var(--microtype)', fill: 'var(--text-muted)' }}
      tickFormatter={compactINR}
      width={showY ? yWidth : 0}
      hide={!showY}
      domain={['auto', 'auto']}
    />,
    <Tooltip isAnimationActive={false} key="tip" content={<ChartTooltip labelFor={labelFor} />} />,
  ];
}

const SIGNED_NEGATIVE = 'var(--color-rose)';

export function MonthlyValues({ rows, metric, label }) {
  if (!rows.length) return null;
  return (
    <details className="monthly-values">
      <summary>Monthly amounts</summary>
      <div tabIndex={0} role="region" aria-label={label}>
        <table>
          <thead><tr><th scope="col">Month</th><th scope="col">{label}</th></tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={index}>
              <th scope="row">{row.label ?? row.month ?? index + 1}</th>
              <td>{fmtMoney(toNum(row[metric]))}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  );
}

function InlineChart({ data, metric, type, color, span }) {
  const reduced = useReducedMotion();
  if (!Array.isArray(data) || data.length === 0 || !metric) return null;
  const showY = span > 12;
  const margin = { top: 5, right: 10, left: 0, bottom: 5 };

  return (
    <div className="inline-chart-glass-card">
      <div className="inline-chart-meta">
        <span className="meta-tag">Projection{span ? ` · ${span}M horizon` : ''}</span>
        <span className="meta-metric">{String(metric).toUpperCase()}</span>
      </div>
      <ResponsiveContainer width="100%" height={160}>
        {type === 'line' ? (
          <LineChart data={data} margin={margin}>
            {cartesianParts({ showY })}
            <Line isAnimationActive={!reduced} animationDuration={180} type="monotone" dataKey={metric} stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: color }} />
          </LineChart>
        ) : (
          <BarChart data={data} margin={margin}>
            {cartesianParts({ showY })}
            <Bar isAnimationActive={!reduced} animationDuration={180} dataKey={metric} radius={[4, 4, 0, 0]} maxBarSize={22}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={Number(entry[metric]) < 0 ? SIGNED_NEGATIVE : color} />
              ))}
            </Bar>
          </BarChart>
        )}
      </ResponsiveContainer>
      <MonthlyValues rows={data} metric={metric} label={String(metric)} />
    </div>
  );
}

function TelemetryChart({ type, data, breakdown, tab, labelFor, onAddRecords }) {
  const reduced = useReducedMotion();
  if (!data.length) {
    return (
      <div className="telemetry-empty-state">
        <BarChart3 size={20} aria-hidden="true" />
        <strong>No records yet</strong>
        <span>Add a month to see your chart.</span>
        <button type="button" onClick={onAddRecords}>Add records</button>
      </div>
    );
  }

  if (type === 'pie') {
    if (!breakdown.length) {
      return <div className="telemetry-empty-state"><span>No positive values to break down.</span></div>;
    }
    return <AllocationChart data={breakdown} />;
  }

  const margin = { top: 8, right: 8, left: -4, bottom: 5 };
  const parts = cartesianParts({ labelFor, yWidth: 56 });

  return (
    <ResponsiveContainer width="100%" height={210}>
      {type === 'line' ? (
        <LineChart data={data} margin={margin}>
          {parts}
          <Line isAnimationActive={!reduced} animationDuration={180} type="monotone" dataKey="value" name={chartLabel[tab]} stroke="var(--accent)" strokeWidth={2.5} dot={{ r: 2 }} activeDot={{ r: 5 }} />
        </LineChart>
      ) : (
        <BarChart data={data} margin={margin}>
          {parts}
          <Bar isAnimationActive={!reduced} animationDuration={180} dataKey="value" name={chartLabel[tab]} radius={[3, 3, 0, 0]} maxBarSize={18}>
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.value < 0 ? SIGNED_NEGATIVE : 'var(--accent)'} />
            ))}
          </Bar>
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}

/* ========================================================================
   SMALL PRESENTATIONAL COMPONENTS
   ======================================================================== */
function KpiCard({ variant, Icon, iconColor, label, value, tone = '', note, noteTone = '', title }) {
  const c = KPI_CLASSES[variant];
  return (
    <div className={c.card} title={title}>
      <div className={c.top}>
        <Icon size={variant === 'command' ? 14 : 13} color={iconColor} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <strong className={`${c.value} ${tone} tabular-nums`}>{value}</strong>
      <span className={`${c.note} ${noteTone}`}>{note}</span>
    </div>
  );
}

function EngineInfoCard({ onClose }) {
  return (
    <div className="engine-info-overlay-card animate-in" role="dialog" aria-label="How agent consensus works">
      <div className="engine-info-header">
        <div className="engine-info-title">
          <Cpu size={15} style={{ color: 'var(--accent)' }} aria-hidden="true" />
          <strong>How specialists work</strong>
        </div>
        <button type="button" className="engine-info-close" onClick={onClose} aria-label="Close">
          <X size={14} />
        </button>
      </div>
      <p className="engine-info-desc">
        Four specialists look at your records from different angles. You can review their findings below an answer.
      </p>
      <div className="engine-agents-grid">
        {AGENTS.map(({ id, name, Icon, desc }) => (
          <div key={id} className={`agent-desc-card ${id}`}>
            <span className="agent-symbol"><Icon size={15} aria-hidden="true" /></span>
            <div><strong>{name} agent</strong><p>{desc}</p></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CoachDrawer({ side, children, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={'coach-drawer ' + side}
    aria-label={side === 'left' ? 'Conversation history' : 'Charts and money summary'}
    onCancel={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
    {children}
  </dialog>;
}

function CommandCenter({ hasRecords, prompts, showAll, onToggleAll, onPick }) {
  return (
    <div className="financial-command-center">
      <div className="command-hero-block">
        <h1 className="command-hero-heading">How can I help you today?</h1>
        <p className="command-hero-subheading">{hasRecords ? 'Choose a question to edit before sending, or write your own.' : <>For answers about your money, <Link to="/records">add a month of records</Link> first.</>}</p>
      </div>

      <div className="try-questions-container">
        <div className="try-questions-top-bar">
          <h2 className="try-questions-heading">
            <FileText size={16} aria-hidden="true" />
            <span>Try these questions</span>
          </h2>
          {prompts.length > 3 && <button type="button" className="try-questions-view-all-btn" onClick={onToggleAll} aria-expanded={showAll}>
            <span>{showAll ? 'Show less' : 'More questions'}</span>
            {showAll ? <ChevronUp size={12} /> : <ArrowRight size={12} />}
          </button>}
        </div>
        <div className="try-questions-cards-grid">
          {(showAll ? prompts : prompts.slice(0, 3)).map((card, idx) => (
            <button
              key={idx}
              type="button"
              className="try-question-action-card"
              onClick={() => onPick(card.text)}
            >
              <p className="try-question-content-text">{card.text}</p>
              <ArrowRight size={14} className="try-question-arrow-ico" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ========================================================================
   HISTORY SIDEBAR
   ======================================================================== */
function HistorySidebar({
  className, rail, conversations, groups, currentId, search, onSearch,
  onNew, onSelect, onRename, onDelete, onToggleRail, onExpandRail, onClose,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [menuId, setMenuId] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const cancelRename = useRef(false);

  const closeMenu = useCallback(() => { setMenuId(null); setConfirmId(null); }, []);

  useEffect(() => {
    if (!menuId) return undefined;
    const onPointerDown = (e) => { if (!e.target.closest?.('.conv-item-actions')) closeMenu(); };
    const onKey = (e) => { if (e.key === 'Escape') closeMenu(); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuId, closeMenu]);

  const startRename = (conv) => {
    cancelRename.current = false;
    setEditingId(conv.id);
    setEditingTitle(conv.title || '');
    closeMenu();
  };

  const saveRename = (id) => {
    if (cancelRename.current) { cancelRename.current = false; return; }
    const title = editingTitle.trim();
    if (title) onRename(id, title);
    setEditingId(null);
  };

  if (rail) {
    return (
      <aside className={className} aria-label="Conversation history">
        <div className="rail-content">
          <button type="button" className="mobile-close-drawer-btn" onClick={onClose} aria-label="Close conversations"><X size={16}/></button>
          <button type="button" className="rail-expand-btn" onClick={onExpandRail} aria-label="Expand chat history" title="Expand history">
            <PanelLeftOpen size={16} />
          </button>
          <div className="rail-icon-badge-wrap" title={`${conversations.length} conversations`}>
            <Clock size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            {conversations.length > 0 && <span className="rail-badge">{conversations.length}</span>}
          </div>
          <div className="rail-divider" />
          <button type="button" className="rail-item-btn highlight-btn" onClick={onNew} title="New chat" aria-label="New chat">
            <Plus size={16} />
          </button>
          {conversations.slice(0, 6).map((conv) => (
            <button
              key={conv.id}
              type="button"
              className={`rail-item-btn ${conv.id === currentId ? 'active' : ''}`}
              onClick={() => onSelect(conv.id)}
              title={conv.title}
              aria-label={conv.title || 'Conversation'}
              aria-current={conv.id === currentId ? 'true' : undefined}
            >
              <MessageSquare size={14} />
            </button>
          ))}
        </div>
      </aside>
    );
  }

  return (
    <aside className={className} aria-label="Conversation history">
      <div className="sidebar-conversations-header">
        <h2 className="sidebar-conversations-title">Conversations</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--u)' }}>
          <button type="button" className="sidebar-sliders-btn" onClick={onToggleRail} title="Compact history" aria-label="Compact conversation history">
            <List size={16} />
          </button>
          <button type="button" className="mobile-close-drawer-btn mobile-only" onClick={onClose} aria-label="Close conversations">
            <X size={15} />
          </button>
        </div>
      </div>

      <button type="button" className="btn-new-conversation" onClick={onNew}>
        <Plus size={15} aria-hidden="true" />
        <span>New conversation</span>
      </button>

      <div className="conversations-search-box">
        <Search size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} aria-hidden="true" />
        <input
          type="search"
          placeholder="Search conversations..."
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          aria-label="Search conversations"
        />
        {search && (
          <button type="button" className="clear-search-btn" onClick={() => onSearch('')} aria-label="Clear search">
            <X size={12} />
          </button>
        )}
      </div>

      <div className="history-items-container">
        {conversations.length === 0 ? (
          <div className="history-empty">
            <Compass size={22} className="empty-ico" aria-hidden="true" />
            <p>No conversations yet</p>
            <span className="history-empty-sub">Your advisory chats will appear here</span>
          </div>
        ) : Object.values(groups).every((list) => list.length === 0) ? (
          <div className="history-empty"><p>No matches for “{search}”</p></div>
        ) : (
          Object.entries(groups).map(([groupTitle, list]) => {
            if (!list.length) return null;
            return (
              <div key={groupTitle} className="chat-conv-group">
                <span className="chat-conv-group-title">{groupTitle}</span>
                {list.map((conv) => {
                  const isActive = conv.id === currentId;
                  const isEditing = editingId === conv.id;
                  const when = conv.timeAgo || relativeTime(conv.updated_at || conv.updatedAt || conv.created_at || conv.createdAt);
                  const title = conv.title || 'Untitled conversation';

                  return (
                    <div key={conv.id} className={`chat-conv-item ${isActive ? 'active' : ''}`}>
                      {isEditing ? (
                        <div className="conv-item-left">
                          <MessageSquare size={16} className="conv-item-icon" aria-hidden="true" />
                          <input
                            type="text"
                            className="conv-rename-input"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onBlur={() => saveRename(conv.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveRename(conv.id);
                              if (e.key === 'Escape') { cancelRename.current = true; setEditingId(null); }
                            }}
                            aria-label="Conversation title"
                            autoFocus
                          />
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="conv-item-left conv-select-btn"
                          onClick={() => onSelect(conv.id)}
                          aria-current={isActive ? 'true' : undefined}
                        >
                          <MessageSquare size={16} className="conv-item-icon" aria-hidden="true" />
                          <span className="conv-item-text-wrap">
                            <span className="conv-title-text" title={title}>{title}</span>
                            {when && <span className="conv-time-sub">{when}</span>}
                          </span>
                        </button>
                      )}

                      <div className="conv-item-actions">
                        <button
                          type="button"
                          className="conv-dots-btn"
                          onClick={() => { setConfirmId(null); setMenuId((cur) => (cur === conv.id ? null : conv.id)); }}
                          title="Options"
                          aria-label={`Options for ${title}`}
                          aria-haspopup="menu"
                          aria-expanded={menuId === conv.id}
                        >
                          <MoreVertical size={14} />
                        </button>
                        {menuId === conv.id && (
                          <div className="conversation-action-menu" role="menu">
                            {confirmId === conv.id ? (
                              <>
                                <span className="conversation-confirm-text">Delete this conversation and its local history?</span>
                                <button type="button" role="menuitem" className="delete" onClick={() => { onDelete(conv.id); closeMenu(); }}>
                                  <Trash2 size={13} /> Delete
                                </button>
                                <button type="button" role="menuitem" onClick={() => setConfirmId(null)}>
                                  <X size={13} /> Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" role="menuitem" onClick={() => startRename(conv)}>
                                  <Edit2 size={13} /> Rename
                                </button>
                                <button type="button" role="menuitem" className="delete" onClick={() => setConfirmId(conv.id)}>
                                  <Trash2 size={13} /> Delete
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

/* ========================================================================
   MESSAGE BUBBLE
   ======================================================================== */
function MessageBubble({
  msg, index, msgKey, previousUserText, userName, open, onToggle,
  copied, shared, feedbackValue, forecast, graphType, graphSpan, vizColor, goalFallback,
  onCopy, onShare, onRetry, onFeedback, onNavigate,
}) {
  const isAssistant = msg.role === 'assistant';
  const activeAgents = isAssistant && msg.agents ? AGENTS.filter((a) => msg.agents[a.id]) : [];
  const hasDebate = Array.isArray(msg.collaborationLog) && msg.collaborationLog.length > 0;
  const consensusOpen = open[`${msgKey}:consensus`] ?? false;
  const mathOpen = open[`${msgKey}:math`] ?? false;
  const debateOpen = open[`${msgKey}:debate`] ?? false;
  const confidence = confidencePct(msg.confidence);

  return (
    <div
      className={`chat-bubble-row ${isAssistant ? 'assistant-side' : 'user-side'} animate-in`}
      style={{ '--delay': `${Math.min(index * 20, 160)}ms` }}
    >
      <div className="message-avatar" aria-hidden="true">
        {isAssistant ? <Bot size={15} /> : <User size={14} />}
      </div>

      <div className={`chat-message-bubble ${msg.role}`}>
        <div className="bubble-meta-bar">
          <div className="bubble-role-title">
            {isAssistant ? (
              <>
                <span className="role-name">FinTwin</span>

              </>
            ) : (
              <span className="role-name">{userName || 'You'}</span>
            )}
          </div>
          <div className="bubble-actions">
            {msg.date && <span className="bubble-timestamp">{msg.date}</span>}
            {isAssistant && (
              <button type="button" className="copy-bubble-btn" onClick={() => onCopy(msg.text, msgKey)} title="Copy" aria-label="Copy response">
                {copied ? <Check size={12} color="var(--success)" /> : <Copy size={12} />}
              </button>
            )}
          </div>
        </div>

        <FormattedMessageText text={msg.text} isStreaming={msg.isStreaming} onNavigate={onNavigate} />

        {isAssistant && msg.verdict && (
          <div className={`verdict-pill-badge ${msg.verdictTone || ''}`}>
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{msg.verdict}</span>
            {confidence !== null && <span className="confidence-chip">{confidence}%</span>}
          </div>
        )}

        {isAssistant && msg.keyFigures?.length > 0 && (
          <div className="structured-key-figures-grid">
            {msg.keyFigures.map((kf, i) => (
              <div key={i} className="key-figure-tile">
                <span className="kf-label">{kf.label}</span>
                <strong className="kf-value tabular-nums">{kf.value}</strong>
              </div>
            ))}
          </div>
        )}

        {msg.metric && !msg.isStreaming && (
          <div className="bubble-inline-chart-wrap">
            <InlineChart
              data={msg.vizPayload?.series || forecast}
              metric={msg.metric}
              type={graphType}
              color={vizColor}
              span={msg.vizPayload?.horizon || graphSpan}
            />
          </div>
        )}



        {isAssistant && msg.assumptions?.length > 0 && (
          <details className="answer-assumptions"><summary><Info size={14} aria-hidden="true" /> What this assumes</summary>
            <ul>{msg.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul>
          </details>
        )}

        {isAssistant && msg.mathSteps?.length > 0 && (
          <div className="math-accordion-wrap">
            <button type="button" className="math-toggle-btn" onClick={() => onToggle(msgKey, 'math', false)} aria-expanded={mathOpen}>
              <span className="math-toggle-label">
                <Calculator size={13} aria-hidden="true" />
                <span>{mathOpen ? 'Hide arithmetic' : 'Show the math'}</span>
              </span>
              {mathOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
            {mathOpen && (
              <div className="math-steps-body">
                {msg.mathSteps.map((step, i) => {
                  const { badge, val } = formatMathStep(step);
                  return (
                    <div key={i} className="math-balance-row">
                      <span className="math-formula-badge font-mono">{badge}</span>
                      <span className="math-balance-val tabular-nums font-mono">{val}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeAgents.length > 0 && (
          <div className="chat-consensus-accordion">
            <button type="button" className="consensus-toggle-btn" onClick={() => onToggle(msgKey, 'consensus', false)} aria-expanded={consensusOpen}>
              <div className="toggle-left">
                <Cpu size={14} className="consensus-icon" aria-hidden="true" />
                <span className="toggle-title">Specialist review</span>
                <span className="consensus-aligned-tag">{activeAgents.length} active</span>
              </div>
              <div className="toggle-right">{consensusOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</div>
            </button>

            {consensusOpen && (
              <div className="consensus-drawer-body">
                <div className="chat-agent-pills-grid">
                  {activeAgents.map(({ id, name, Icon, metricLabel }) => {
                    const agent = msg.agents[id];
                    const metric = agent.metric ?? (id === 'goal' ? goalFallback : null);
                    return (
                      <div key={id} className={`chat-agent-mini-card ${id}`}>
                        <div className="mini-card-header">
                          <div className="mini-card-title">
                            <span className="agent-symbol"><Icon size={12} aria-hidden="true" /></span>
                            <strong>{name}</strong>
                          </div>
                          {agent.status && <span className="agent-status-badge">{agent.status}</span>}
                        </div>
                        {agent.localSummary ? <p>{agent.headline}</p> : metric !== null && metric !== undefined && (
                          <div className="mini-card-metric">
                            <span>{metricLabel}</span>
                            <strong className="tabular-nums font-mono">{metric}</strong>
                          </div>
                        )}
                        {agent.signal && <p className="mini-card-signal">{ensureRupees(agent.signal)}</p>}
                      </div>
                    );
                  })}
                </div>

                {hasDebate && (
                  <div className="debate-log-subsection">
                    <button type="button" className="toggle-debate-btn" onClick={() => onToggle(msgKey, 'debate', false)} aria-expanded={debateOpen}>
                      <span>{debateOpen ? 'Hide' : 'Show'} review details ({msg.collaborationLog.length} steps)</span>
                      {debateOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                    {debateOpen && (
                      <div className="debate-steps-stream">
                        {msg.collaborationLog.map((step, i) => (
                          <div key={i} className="debate-step-item">
                            <span className="step-sender-badge">{step.sender || 'agent'}</span>
                            <span className="step-content-text">{ensureRupees(step.content)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {isAssistant && !msg.isStreaming && (
          <>
          {msg.source && <details className="answer-source"><summary>Answer source</summary>{msg.source}</details>}
          <div className="bubble-bottom-actions">
            <div className="bubble-left-actions">
              <button type="button" className="bubble-action-btn" onClick={() => onShare(msg, msgKey)} aria-label="Share response">
                {shared ? <Check size={11} color="var(--success)" /> : <Share2 size={11} />}
                <span>{shared ? 'Copied' : 'Share'}</span>
              </button>

              {previousUserText && (
                <button type="button" className="bubble-action-btn" onClick={() => onRetry(previousUserText)} aria-label="Retry this question">
                  <RotateCcw size={11} />
                  <span>Retry</span>
                </button>
              )}

              {msg.vizPayload?.scenario && (
                <button type="button" className="bubble-action-btn save-scenario-action" onClick={() => onNavigate(scenarioPath(msg.vizPayload))}>
                  <Sparkles size={11} />
                  <span>Save as scenario</span>
                </button>
              )}

              <button
                type="button"
                className="bubble-action-btn feedback-up"
                onClick={() => onFeedback(msgKey, 'up')}
                aria-pressed={feedbackValue === 'up'}
                aria-label="Mark as helpful"
              >
                <ThumbsUp size={11} />
                <span>Helpful</span>
              </button>
              <button
                type="button"
                className="bubble-action-btn feedback-down"
                onClick={() => onFeedback(msgKey, 'down')}
                aria-pressed={feedbackValue === 'down'}
                aria-label="Mark as not helpful"
              >
                <ThumbsDown size={11} />
                <span>Not helpful</span>
              </button>
            </div>
          </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ========================================================================
   COMPOSER
   ======================================================================== */
function Composer({
  inputRef, question, setQuestion, onSubmit, loading, isStreaming, onStop,
  researchOn, onToggleResearch, onAttach, showJump, onJump,
}) {
  const canSend = question.trim().length > 0 && !loading && !isStreaming;

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    if (question) el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [question, inputRef]);

  return (
    <div className="chat-input-area-wrap">
      {showJump && (
        <button type="button" className="jump-latest-btn" onClick={onJump}>
          <ArrowDown size={13} aria-hidden="true" />
          <span>Latest</span>
        </button>
      )}

      <form
        className="ask-fintwin-dock-box"
        onSubmit={(e) => { e.preventDefault(); if (canSend) onSubmit(e); }}
      >
        <div className="ask-fintwin-dock-header">
          <MessageSquare size={14} color="var(--accent)" aria-hidden="true" />
          <span>Ask FinTwin</span>
        </div>

        <textarea
          ref={inputRef}
          rows={1}
          className="ask-fintwin-textarea"
          placeholder="Ask about expenses or savings…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) {
              e.preventDefault();
              if (canSend) onSubmit(e);
            }
          }}
          disabled={loading && !isStreaming}
          maxLength={MAX_QUESTION}
          aria-label="Ask FinTwin"
        />

        <div className="ask-fintwin-bottom-row">
          <details className="coach-tools" onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
          }} onKeyDown={e => {
            if (e.key === 'Escape') {
              e.currentTarget.open = false;
              e.currentTarget.querySelector('summary').focus();
            }
          }}>
            <summary aria-label="Question tools"><Plus size={20}/>{researchOn && 'Research'}</summary>
          <div className="ask-fintwin-left-tools">
            <button type="button" className="ask-tool-btn" onClick={onAttach} title="Upload a statement in Records">
              <Paperclip size={13} aria-hidden="true" />
              <span>Attach<span className="dock-detail"> via Records</span></span>
            </button>
            <button
              type="button"
              className="ask-tool-btn"
              onClick={onToggleResearch}
              title="Ask for market context. This adds a prompt and does not run a live search."
              aria-pressed={researchOn}
            >
              <Globe size={13} aria-hidden="true" />
              <span>Research<span className="dock-detail"> context</span>{researchOn && ' on'}</span>
            </button>
          </div>

          </details>
          <div className="ask-fintwin-right-controls">
            <span className={`ask-char-count ${question.length >= MAX_QUESTION * 0.9 ? 'near-limit' : ''}`}>
              {question.length}/{MAX_QUESTION}
            </span>
            {isStreaming ? (
              <button type="button" className="ask-twin-action-btn" onClick={onStop} style={{ background: 'var(--color-rose)' }}>
                <Square size={12} aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : (
              <button type="submit" className="ask-twin-action-btn" disabled={!canSend}>
                <Send size={13} aria-hidden="true" />
                <span>Ask Twin</span>
              </button>
            )}
          </div>
        </div>
      </form>

      <div className="chat-footer-disclaimer">
        Estimates based on your records. Check the assumptions.
      </div>
    </div>
  );
}

/* ========================================================================
   TELEMETRY PANEL
   ======================================================================== */
export function TelemetryPanel({
  className, records, pieData, hasLedger, kpiCards, activeViz, onClearViz,
  onSaveScenario, onClose, onAddRecords,
  graphType = 'bar',
  onChartTypeChange,
  graphSpan = 12,
  onRangeChange,
  graphMetric = 'expense',
  onMetricChange,
}) {
  const [internalTab, setInternalTab] = useState('Expenses');
  const [internalChartType, setInternalChartType] = useState('bar');
  const [internalRange, setInternalRange] = useState('12');

  const tab = graphMetric ? (METRIC_TO_TAB[graphMetric] || internalTab) : internalTab;
  const setTab = (name) => {
    setInternalTab(name);
    if (onMetricChange) {
      onMetricChange(TAB_TO_METRIC[name] || 'expense');
    }
  };

  const chartType = graphType || internalChartType;
  const setChartType = (type) => {
    setInternalChartType(type);
    if (onChartTypeChange) {
      onChartTypeChange(type);
    }
  };

  const range = (graphSpan !== undefined && graphSpan !== null) ? String(graphSpan) : internalRange;
  const setRange = (newRange) => {
    setInternalRange(newRange);
    if (onRangeChange) {
      onRangeChange(newRange === 'all' ? 'all' : Number(newRange));
    }
  };

  const isPie = chartType === 'pie';

  const chartData = useMemo(() => {
    const count = range === 'all' ? records.length : Number(range);
    return records.slice(-count).map((r) => ({ ...r, value: r[tab] }));
  }, [records, range, tab]);

  const labelFor = useMemo(() => {
    const lookup = new Map(chartData.map((d) => [d.month, d.label]));
    return (value) => lookup.get(value) ?? value;
  }, [chartData]);

  const breakdown = useMemo(() => {
    if (!hasLedger || !pieData?.length) return [];
    return pieData
      .filter((item) => Number(item.value) > 0);
  }, [hasLedger, pieData]);

  const heading = isPie ? 'Latest monthly allocation' : tab === 'Net worth' ? 'Money left to date minus the first loan balance' : tab === 'Surplus' ? 'Money left each month' : `Monthly ${chartLabel[tab].toLowerCase()}`;

  return (
    <aside className={className} aria-label="Telemetry">
      <div className="telemetry-sidebar-header">
        <div className="telemetry-header-titles">
          <h2 className="telemetry-main-title">
            <BarChart3 size={16} color="var(--accent)" aria-hidden="true" />
            <span>Charts</span>
          </h2>
          <span className="telemetry-synced-subtitle">
            {hasLedger ? 'From your records' : 'Profile values only. Add records to see history.'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--compact)' }}>
          <label className="telemetry-timeframe-dropdown" title={isPie ? 'Allocation uses the latest ledger month' : 'Choose history range'}>
            <select aria-label="Telemetry history range" value={range} onChange={(e) => setRange(e.target.value)} disabled={isPie}>
              <option value="1">1 month</option>
              <option value="3">3 months</option>
              <option value="6">6 months</option>
              <option value="12">12 months</option>
              <option value="all">All data</option>
            </select>
            <ChevronDown size={12} aria-hidden="true" />
          </label>
          <button type="button" className="mobile-close-drawer-btn mobile-only" onClick={onClose} aria-label="Close telemetry">
            <X size={15} />
          </button>
        </div>
      </div>

      {activeViz && (
        <div className="active-scenario-banner">
          <div className="active-scenario-tag">
            <Sparkles size={12} aria-hidden="true" />
            <span>{activeViz.scenario_label || activeViz.scenario}</span>
          </div>
          <div className="active-scenario-actions">
            <button type="button" className="scenario-link-btn" onClick={() => onSaveScenario(activeViz)} title="Save as scenario">
              <span>Save</span>
              <ArrowRight size={10} aria-hidden="true" />
            </button>
            <button type="button" className="reset-viz-btn" onClick={onClearViz} title="Reset" aria-label="Reset scenario">
              <X size={11} />
            </button>
          </div>
        </div>
      )}

      <div className="telemetry-tab-strip" role="group" aria-label="Metric">
        {TELEMETRY_TABS.map((name) => (
          <button
            key={name}
            type="button"
            className={`telemetry-tab-button ${tab === name ? 'active' : ''}`}
            onClick={() => setTab(name)}
            aria-pressed={tab === name}
            disabled={isPie}
          >
            {chartLabel[name]}
          </button>
        ))}
      </div>

      <h3 className="telemetry-chart-heading">{heading}</h3>

      <div className="telemetry-chart-controls" role="group" aria-label="Chart type">
        {CHART_TYPES.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`telemetry-chart-type-btn ${chartType === id ? 'active' : ''}`}
            onClick={() => setChartType(id)}
            aria-pressed={chartType === id}
            title={`${label} chart`}
          >
            <Icon size={13} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="chart-display-container" style={{ minHeight: 'var(--chat-chart-height)', height: 'var(--chat-chart-height)' }} role="group" aria-label={`${heading} chart`}>
        <TelemetryChart
          type={chartType}
          data={chartData}
          breakdown={breakdown}
          tab={tab}
          labelFor={labelFor}
          onAddRecords={onAddRecords}
        />
      </div>

      {!isPie && <MonthlyValues rows={chartData} metric="value" label={heading} />}
      <div className="telemetry-kpi-quad-grid">
        {kpiCards.map((card) => <KpiCard key={card.id} variant="telemetry" {...card} />)}
      </div>
    </aside>
  );
}

/* ========================================================================
   PAGE
   ======================================================================== */
export default function ChatPage() {
  // Historical records and the dashboard's projection horizon have different units.
  const [historySpan, setHistorySpan] = useState(12);
  const navigate = useNavigate();
  const {
    user, chat = [], months = [], profile, forecast, pieData,
    graphMetric, setGraphMetric, graphSpan, graphType, setGraphType,
    question, setQuestion, handleQuestionSend, retryLastQuestion, loading,
    backendOnline, activeViz, clearActiveViz, isStreaming,
    abortStream, conversations = [], currentConversationId, createNewConversation,
    renameConversation, deleteConversation, switchConversation,
    suggestedPrompts = [], chatError, theme,
  } = useFinTwin();

  const isMobile = useMediaQuery(MOBILE_QUERY);

  const [historyRail, setHistoryRail] = useState(false);
  const historyPanel = usePanelWidth(PANELS.history);
  const telemetryPanel = usePanelWidth(PANELS.telemetry);
  const historyResizer = usePanelResizer(historyPanel, 1);
  const telemetryResizer = usePanelResizer(telemetryPanel, -1);

  const [mobileDrawer, setMobileDrawer] = useState(null);
  const [showEngineInfo, setShowEngineInfo] = useState(false);
  const [showAllPrompts, setShowAllPrompts] = useState(false);
  const [searchHistory, setSearchHistory] = useState('');
  const [open, setOpen] = useState({});
  const [showJump, setShowJump] = useState(false);

  const [feedback, setFeedback] = usePersistentState(STORAGE.feedback, {});
  const [copiedKey, flashCopied] = useTransient(2000);
  const [sharedKey, flashShared] = useTransient(2200);
  const [toast, flashToast] = useTransient(2400);

  const streamRef = useRef(null);
  const inputRef = useRef(null);
  const stickRef = useRef(true);

  /* ---------- derived data ---------- */
  // Research context is derived from the text itself, so it can never get out of sync with the textarea.
  const researchOn = question.includes(RESEARCH_MARKER);

  const telemetryRecords = useMemo(() => {
    const ordered = [...months]
      .filter((item) => item?.month)
      .sort((a, b) => String(a.month).localeCompare(String(b.month)));
    let position = -(Number(ordered[0]?.loansOutstanding) || 0);

    return ordered.map((record) => {
      const income = (Number(record.activeIncome) || 0) + (Number(record.passiveIncome) || 0);
      const expenses = (Number(record.moneySpent) || 0)
        + (Number(record.emiMonthly) || 0)
        + (Number(record.miscellaneousCharges) || 0);
      const surplus = income - expenses;
      position += surplus;
      const date = new Date(`${record.month}-01T00:00:00`);
      return {
        month: record.month,
        label: Number.isNaN(date.getTime())
          ? String(record.month)
          : date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }),
        Expenses: expenses,
        Inflows: income,
        Surplus: surplus,
        'Net worth': position,
      };
    });
  }, [months]);

  const kpis = useMemo(() => {
    const income = toNum(profile?.income);
    const outflow = toNum(profile?.outflow);
    const emi = toNum(profile?.emi);
    const credit = toNum(profile?.creditScore) || null;
    const surplus = toNum(profile?.savings) ?? (income !== null && outflow !== null ? income - outflow : null);
    const dti = income && emi !== null ? (emi / income) * 100 : null;
    return { income, outflow, surplus, credit, dti };
  }, [profile]);

  const deltas = useMemo(() => {
    const make = (curr, prev, higherIsBetter) => {
      if (!Number.isFinite(curr) || !Number.isFinite(prev) || prev === 0) return null;
      const pct = ((curr - prev) / Math.abs(prev)) * 100;
      const improving = higherIsBetter ? pct > 0 : pct < 0;
      return {
        text: `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% vs previous month`,
        tone: pct === 0 ? '' : improving ? 'good' : 'alert',
      };
    };
    if (telemetryRecords.length < 2) return {};
    const last = telemetryRecords[telemetryRecords.length - 1];
    const prev = telemetryRecords[telemetryRecords.length - 2];
    return {
      inflow: make(last.Inflows, prev.Inflows, true),
      outflow: make(last.Expenses, prev.Expenses, false),
      surplus: make(last.Surplus, prev.Surplus, true),
    };
  }, [telemetryRecords]);

  const commandCards = useMemo(() => {
    const note = (delta, fallback) => ({ note: delta?.text ?? fallback, noteTone: delta?.tone ?? '' });
    return [
      { id: 'inflow', Icon: ArrowDown, iconColor: 'var(--success)', label: 'Monthly inflow', value: fmtMoney(kpis.income), ...note(deltas.inflow, 'No prior month') },
      { id: 'outflow', Icon: ArrowUpRight, iconColor: 'var(--color-rose)', label: 'Monthly outflow', value: fmtMoney(kpis.outflow), ...note(deltas.outflow, 'No prior month') },
      {
        id: 'surplus', Icon: Scale, iconColor: 'var(--text-muted)', label: 'Net surplus', value: fmtMoney(kpis.surplus),
        tone: kpis.surplus === null ? '' : kpis.surplus < 0 ? 'alert' : 'good', ...note(deltas.surplus, 'No prior month'),
      },
      {
        id: 'dti', Icon: Landmark, iconColor: 'var(--text-muted)', label: 'Loan payments',
        value: kpis.dti === null ? NO_DATA : `${kpis.dti.toFixed(1)}%`, tone: toneBelow(kpis.dti, DTI_LIMITS), note: 'Share of income',
      },
      {
        id: 'credit', Icon: CreditCard, iconColor: 'var(--text-muted)', label: 'Credit score',
        value: kpis.credit === null ? NO_DATA : String(kpis.credit), tone: toneAbove(kpis.credit, CREDIT_LIMITS),
        note: 'CIBIL scale, 300 to 900', title: 'CIBIL scale (300-900).',
      },
    ];
  }, [kpis, deltas]);

  const telemetryCards = useMemo(() => {
    const scope = months.length ? 'Latest recorded month' : 'Profile estimate';
    const byId = Object.fromEntries(commandCards.map((c) => [c.id, c]));
    return [
      { ...byId.outflow, label: 'Money spent', note: scope, noteTone: '' },
      { ...byId.inflow, label: 'Money received', note: scope, noteTone: '' },
      { ...byId.surplus, label: 'Money left', note: scope, noteTone: '' },
      byId.dti,
      { ...byId.credit, note: kpis.credit === null ? 'Not entered' : 'From your records' },
    ];
  }, [commandCards, months.length, kpis.credit]);

  const groupedConversations = useMemo(() => {
    const groups = { 'Recent (7 days)': [], Older: [] };
    const needle = searchHistory.trim().toLowerCase();
    const now = Date.now();
    conversations
      .filter((c) => (c.title || '').toLowerCase().includes(needle))
      .forEach((c) => {
        if (String(c.group).toLowerCase() === 'older') groups.Older.push(c);
        else if (c.group) groups['Recent (7 days)'].push(c);
        else {
          const time = new Date(c.updated_at || c.updatedAt || c.created_at || c.createdAt || now).getTime();
          (now - time > 7 * 86400000 ? groups.Older : groups['Recent (7 days)']).push(c);
        }
      });
    return groups;
  }, [conversations, searchHistory]);

  const visiblePrompts = useMemo(() => {
    const starters = [
      { text: 'How much might I spend next month?' },
      { text: 'How much could I save next month?' },
      { text: 'What share of my pay goes to loans?' },
    ];
    const questions = suggestedPrompts.length ? suggestedPrompts : DEFAULT_PROMPTS;
    return [...starters, ...questions.filter(q => !starters.some(p => p.text === q.text))];
  }, [suggestedPrompts]);

  const lastUserPrompt = useMemo(() => {
    for (let i = chat.length - 1; i >= 0; i--) if (chat[i].role === 'user') return chat[i].text;
    return '';
  }, [chat]);

  const activeView = graphViews.find((v) => v.id === graphMetric) || graphViews[0];
  const goalFallback = kpis.surplus === null ? null : `${currency(kpis.surplus)}/mo`;

  /* ---------- actions ---------- */
  const toggleRail = useCallback(() => setHistoryRail(v => !v), []);
  const handleCompactToggle = useCallback(() => {
    setHistoryRail(false);
    setMobileDrawer(d => d === 'left' ? null : 'left');
  }, []);
  const toggleTelemetry = useCallback(() => setMobileDrawer(d => d === 'right' ? null : 'right'), []);

  const handleSwitchConversation = useCallback((id) => {
    if (isStreaming) abortStream();
    stickRef.current = true;
    switchConversation(id);
    setMobileDrawer((d) => (d === 'left' ? null : d));
  }, [isStreaming, abortStream, switchConversation]);

  const handleNewConversation = useCallback(() => {
    if (isStreaming) abortStream();
    stickRef.current = true;
    createNewConversation();
    setMobileDrawer((d) => (d === 'left' ? null : d));
  }, [isStreaming, abortStream, createNewConversation]);

  const submit = useCallback((e) => {
    stickRef.current = true;
    handleQuestionSend(e);
  }, [handleQuestionSend]);

  const toggleResearchContext = () => {
    const stripped = question
      .split(RESEARCH_MARKER).join('')
      .replace(/\s+$/, '')
      .trim();
    setQuestion(researchOn ? stripped : `${stripped}${stripped ? ' ' : ''}${RESEARCH_MARKER}`);
  };

  const toggleOpen = useCallback((msgKey, section, defaultOpen) => {
    const k = `${msgKey}:${section}`;
    setOpen((prev) => ({ ...prev, [k]: !(prev[k] ?? defaultOpen) }));
  }, []);

  const handleCopy = useCallback(async (text, key) => {
    if (await copyText(text)) flashCopied(key);
  }, [flashCopied]);

  const handleShare = useCallback(async (msg, key) => {
    const text = `FinTwin Advisory\n\n${msg.verdict ? `Verdict: ${msg.verdict}\n` : ''}${msg.text}\n\n(Estimates only, not financial advice.)`;
    if (navigator.share) {
      try { await navigator.share({ title: 'FinTwin Insight', text }); } catch { /* dismissed */ }
    } else if (await copyText(text)) {
      flashShared(key);
    }
  }, [flashShared]);

  const handleFeedback = useCallback((key, type) => {
    const current = feedback[key];
    setFeedback({ ...feedback, [key]: current === type ? null : type });
    if (current !== type) flashToast(type === 'up' ? 'Marked as helpful' : 'Marked for review');
  }, [feedback, setFeedback, flashToast]);

  const exportConversation = () => {
    if (!chat.length) return;
    const header = `FinTwin Advisory\nGenerated: ${new Date().toLocaleString()}\nLedger: ${months.length} months\n${'='.repeat(60)}\n\n`;
    const body = chat.map((m) => {
      const who = m.role === 'assistant' ? 'FINTWIN' : (user?.name?.toUpperCase() || 'USER');
      const pct = confidencePct(m.confidence);
      const verdict = m.verdict ? `Verdict: [${m.verdict}${pct !== null ? ` (${pct}%)` : ''}]\n` : '';
      const figures = m.keyFigures?.length
        ? `Key figures:\n${m.keyFigures.map((kf) => `  - ${kf.label}: ${kf.value}`).join('\n')}\n`
        : '';
      return `[${who}${m.date ? ` • ${m.date}` : ''}]\n${verdict}${figures}${m.text}\n`;
    }).join('\n------------------------------------------------------\n\n');

    const url = URL.createObjectURL(new Blob([header + body], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `fintwin-advisory-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  /* ---------- scrolling ---------- */
  const handleScroll = () => {
    const el = streamRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    stickRef.current = nearBottom;
    setShowJump(!nearBottom);
  };

  const jumpToLatest = () => {
    const el = streamRef.current;
    if (!el) return;
    stickRef.current = true;
    el.scrollTop = el.scrollHeight;
    setShowJump(false);
  };

  // Follow new content only while the reader is already at the bottom.
  useEffect(() => {
    const el = streamRef.current;
    if (!el || !stickRef.current) return;
    const answer = el.lastElementChild;
    if (answer?.classList.contains('assistant-side') && !chatError) {
      // Follow the reply only until its first line reaches the top.
      const top = answer.getBoundingClientRect().top - el.getBoundingClientRect().top;
      el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + top);
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, [chat, loading, isStreaming, chatError]);

  /* ---------- effects ---------- */
  useEffect(() => { setOpen({}); }, [currentConversationId]);



  useEffect(() => {
    document.documentElement.classList.add('chat-page-locked');
    document.body.classList.add('chat-page-locked');
    return () => {
      document.documentElement.classList.remove('chat-page-locked');
      document.body.classList.remove('chat-page-locked');
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      const key = e.key?.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && key === 'k') { e.preventDefault(); inputRef.current?.focus(); }
      else if (mod && key === 'b') { e.preventDefault(); handleCompactToggle(); }
      else if (mod && (e.key === '\\' || e.key === '/')) { e.preventDefault(); toggleTelemetry(); }
      else if (e.key === 'Escape') {
        if (showEngineInfo) setShowEngineInfo(false);
        else if (mobileDrawer) setMobileDrawer(null);
        else if (['INPUT', 'TEXTAREA'].includes(e.target?.tagName)) e.target.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showEngineInfo, mobileDrawer, handleCompactToggle, toggleTelemetry]);

  /* ---------- render ---------- */
  const telemetryOpen = mobileDrawer === 'right';
  const statusLabel = user?.isDemo ? 'Demo' : backendOnline === true ? 'Live' : backendOnline === false ? 'Local' : 'Connecting';
  const statusTitle = user?.isDemo ? 'Example data on this device' : backendOnline === false
    ? 'Using the local financial engine'
    : backendOnline === true ? 'Connected to the FinTwin service' : 'Checking the FinTwin service';

  return (
    <div className="page-container chat-studio-page" data-theme={theme || 'light'}>

      {(backendOnline === false || user?.isDemo) && (
        <div className="offline-twin-banner" role="status">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--s)' }}>
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{user?.isDemo ? 'You are using example records.' : 'Local Twin is using the records on this device.'}</span>
          </div>

        </div>
      )}

      <div
        className="chat-studio-layout coach-layout"
        style={{ '--history-panel-width': `${historyPanel.width}px`, '--telemetry-panel-width': `${telemetryPanel.width}px` }}
      >
        {/* ============ LEFT: HISTORY ============ */}
        {mobileDrawer === 'left' && <CoachDrawer side="left" onClose={() => setMobileDrawer(null)}>
          <HistorySidebar className={'chat-history-sidebar panel' + (historyRail ? ' is-rail' : '')}
          rail={historyRail}
          conversations={conversations}
          groups={groupedConversations}
          currentId={currentConversationId}
          search={searchHistory}
          onSearch={setSearchHistory}
          onNew={handleNewConversation}
          onSelect={handleSwitchConversation}
          onRename={renameConversation}
          onDelete={deleteConversation}
          onToggleRail={toggleRail}
          onExpandRail={toggleRail}
          onClose={() => setMobileDrawer(null)}
          />
          {!isMobile && !historyRail && <div className="chat-panel-resizer left" aria-label="Resize conversation history panel" {...historyResizer} />}
        </CoachDrawer>}

        {/* ============ CENTER: FEED ============ */}
        <section className="chat-feed-center panel" aria-label="Advisor conversation">
          {toast && (
            <div className="feedback-toast-banner" role="status" aria-live="polite">
              <Check size={12} style={{ color: 'var(--success)' }} aria-hidden="true" />
              <span>{toast}</span>
            </div>
          )}

          <div className="center-command-header">
            <div className="center-header-left">
              <strong>Coach</strong>
              <div
                className="consensus-chip-badge"
                role="button"
                tabIndex={0}
                aria-expanded={showEngineInfo}
                title="How specialists review your money"
                style={{ cursor: 'pointer' }}
                onClick={() => setShowEngineInfo((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setShowEngineInfo((v) => !v); }
                }}
              >
                <Cpu size={12} aria-hidden="true" />
                <span>Specialists</span>
              </div>
            </div>

            <div className="center-header-right">
              <span className="coach-status" title={statusTitle}>{statusLabel}</span>
              <button type="button" aria-label="Toggle conversations" onClick={handleCompactToggle}><Clock size={16}/>History</button>
              <button type="button" onClick={handleNewConversation}><Plus size={16}/>New</button>
              <button
                type="button"
                className={`header-badge-btn telemetry-toggle-btn ${telemetryOpen ? 'active' : ''}`}
                onClick={toggleTelemetry}
                title={telemetryOpen ? 'Hide telemetry' : 'Show telemetry'}
                aria-pressed={telemetryOpen}
              >
                <BarChart3 size={13} aria-hidden="true" />
                <span>Charts</span>
              </button>

              {chat.length > 0 && (
                <button type="button" className="header-action-icon-btn" onClick={exportConversation} title="Export transcript" aria-label="Export transcript">
                  <Download size={14} />
                  <span className="desktop-only">Export</span>
                </button>
              )}
            </div>
          </div>

          {showEngineInfo && <EngineInfoCard onClose={() => setShowEngineInfo(false)} />}

          <div
            className={`chat-messages-stream ${chat.length === 0 ? 'empty-state' : ''}`}
            ref={streamRef}
            onScroll={handleScroll}
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-busy={isStreaming}
            aria-label="Conversation"
          >
            {chat.length === 0 ? (
              <CommandCenter
                hasRecords={months.length > 0}
                prompts={visiblePrompts}
                showAll={showAllPrompts}
                onToggleAll={() => setShowAllPrompts((v) => !v)}
                onPick={(text) => { setQuestion(text); inputRef.current?.focus(); }}
              />
            ) : (
              chat.map((msg, index) => {
                const msgKey = msg.id || index;
                return (
                  <MessageBubble
                    key={msgKey}
                    msg={msg}
                    index={index}
                    msgKey={msgKey}
                    previousUserText={index > 0 && chat[index - 1]?.role === 'user' ? chat[index - 1].text : ''}
                    userName={user?.name}
                    open={open}
                    onToggle={toggleOpen}
                    copied={copiedKey === msgKey}
                    shared={sharedKey === msgKey}
                    feedbackValue={feedback[msgKey]}
                    forecast={forecast}
                    graphType={graphType}
                    graphSpan={graphSpan}
                    vizColor={activeView.color}
                    goalFallback={goalFallback}
                    onCopy={handleCopy}
                    onShare={handleShare}
                    onRetry={retryLastQuestion}
                    onFeedback={handleFeedback}
                    onNavigate={navigate}
                  />
                );
              })
            )}

            {loading && !isStreaming && (
              <div className="chat-bubble-row assistant-side animate-in">
                <div className="message-avatar" aria-hidden="true"><Bot size={15} /></div>
                <div className="chat-message-bubble assistant skeleton-bubble">
                  <div className="skeleton-line width-90" />
                  <div className="skeleton-line width-80" />
                  <div className="skeleton-line width-60" />
                  <div className="skeleton-hint">
                    <span className="typing-dot" /><span className="typing-dot" /><span className="typing-dot" />
                    <span>Coordinating agents…</span>
                  </div>
                </div>
              </div>
            )}

            {chatError && (
              <div className="chat-bubble-row assistant-side animate-in" role="alert">
                <div className="message-avatar" aria-hidden="true">
                  <AlertTriangle size={15} color="var(--color-rose)" />
                </div>
                <div className="chat-message-bubble assistant" style={{ borderColor: 'var(--color-rose)' }}>
                  <p style={{ color: 'var(--color-rose)', fontWeight: 600, margin: '0 0 var(--s)' }}>{chatError}</p>
                  {(lastUserPrompt || question) && (
                    <button type="button" className="bubble-action-btn" onClick={() => retryLastQuestion(lastUserPrompt || question)}>
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <Composer
            inputRef={inputRef}
            question={question}
            setQuestion={setQuestion}
            onSubmit={submit}
            loading={loading}
            isStreaming={isStreaming}
            onStop={abortStream}
            researchOn={researchOn}
            onToggleResearch={toggleResearchContext}
            onAttach={() => navigate('/records?upload=1')}
            showJump={showJump && chat.length > 0}
            onJump={jumpToLatest}
          />
        </section>

        {/* ============ RIGHT: TELEMETRY ============ */}
        {telemetryOpen && <CoachDrawer side="right" onClose={() => setMobileDrawer(null)}>
          <TelemetryPanel className="chat-charts-sidebar panel"
          records={telemetryRecords}
          pieData={pieData}
          hasLedger={months.length > 0}
          kpiCards={telemetryCards}
          activeViz={activeViz}
          onClearViz={clearActiveViz}
          onSaveScenario={(viz) => navigate(scenarioPath(viz))}
          onClose={() => setMobileDrawer(null)}
          onAddRecords={() => navigate('/records')}
          graphType={graphType}
          onChartTypeChange={setGraphType}
          graphSpan={historySpan}
          onRangeChange={setHistorySpan}
          graphMetric={graphMetric}
          onMetricChange={setGraphMetric}
          />
          {!isMobile && <div className="chat-panel-resizer right" aria-label="Resize telemetry panel" {...telemetryResizer} />}
        </CoachDrawer>}
      </div>
    </div>
  );
}
