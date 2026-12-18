export function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function currency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function ensureRupees(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/\$\s*(\d[\d,]*(?:\.\d+)?)/g, '₹$1')
    .replace(/\bUSD\s*(\d[\d,]*(?:\.\d+)?)/gi, '₹$1')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*USD\b/gi, '₹$1')
    .replace(/(\d[\d,]*(?:\.\d+)?)\s*(?:dollars?|bucks?)\b/gi, '₹$1')
    .replace(/\$/g, '₹')
    .replace(/₹\s*₹+/g, '₹');
}

export function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function latestByMonth(months) {
  return [...months].sort((a, b) => (a.month > b.month ? -1 : 1))[0] || null;
}

export function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

export const STORAGE_KEYS = {
  user: 'fintwinai:user',
  months: 'fintwinai:months',
  chat: 'fintwinai:chat',
  theme: 'fintwinai:theme',
};

export const defaultInsight = {
  answer: 'Your financial twin profile is calibrated. Ask questions about discretionary expenses, EMI drag, inflation resilience, or life milestones.',
  metric: 'expense',
  title: 'Twin Outlook Baseline',
};

export const graphViews = [
  { id: 'expense', label: 'Expenses', color: 'var(--danger)', icon: 'TrendingDown' },
  { id: 'income', label: 'Income', color: 'var(--chart-blue)', icon: 'TrendingUp' },
  { id: 'savings', label: 'Savings', color: 'var(--success)', icon: 'Landmark' },
  { id: 'netWorth', label: 'Net Worth', color: 'var(--accent)', icon: 'Sparkles' },
];

export const spanOptions = [6, 12, 24, 36];

export const suggestedQuestions = [
  'Can I afford a house in 24 months?',
  'What happens to my savings if inflation jumps 8%?',
  'Should I take on a car loan right now?',
  'How much should I be saving each month?',
  'What is my projected net worth in 3 years?',
  'How can I optimize my monthly expenses and EMI?',
];
