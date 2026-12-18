// Local twin simulation engine - full parity with the backend, used as a
// resilient offline fallback (App.jsx) and for scenario/agent analysis.
// Pure functions, deliberately deterministic so they can be unit-tested.
import { currency, average, toNumber } from './format';

export const demoMonths = [
  { month: '2024-01', activeIncome: 95000, passiveIncome: 12000, creditScore: 760, loansOutstanding: 1800000, emiMonthly: 28000, miscellaneousCharges: 5000, moneySpent: 32000 },
  { month: '2024-02', activeIncome: 95000, passiveIncome: 12000, creditScore: 762, loansOutstanding: 1750000, emiMonthly: 28000, miscellaneousCharges: 4500, moneySpent: 34000 },
  { month: '2024-03', activeIncome: 95000, passiveIncome: 12000, creditScore: 765, loansOutstanding: 1700000, emiMonthly: 28000, miscellaneousCharges: 6200, moneySpent: 31000 },
  { month: '2024-04', activeIncome: 98000, passiveIncome: 12000, creditScore: 768, loansOutstanding: 1650000, emiMonthly: 28000, miscellaneousCharges: 5800, moneySpent: 36000 },
  { month: '2024-05', activeIncome: 98000, passiveIncome: 12000, creditScore: 770, loansOutstanding: 1600000, emiMonthly: 28000, miscellaneousCharges: 5500, moneySpent: 33000 },
  { month: '2024-06', activeIncome: 100000, passiveIncome: 15000, creditScore: 775, loansOutstanding: 1550000, emiMonthly: 28000, miscellaneousCharges: 7000, moneySpent: 35000 },
];

export function buildProfile(months) {
  if (!months.length) {
    return {
      monthsTracked: 0,
      income: 0,
      outflow: 0,
      savings: 0,
      creditScore: 0,
      loanBalance: 0,
      avgIncome: 0,
      avgOutflow: 0,
      avgSpent: 0,
      avgMisc: 0,
      avgEmi: 0,
      emi: 0,
      spendingTrend: 0,
    };
  }

  const ordered = [...months].sort((a, b) => (a.month < b.month ? -1 : 1));
  const latest = ordered[ordered.length - 1];
  const previous = ordered.length > 1 ? ordered[ordered.length - 2] : latest;

  const income = toNumber(latest.activeIncome) + toNumber(latest.passiveIncome);
  const outflow = toNumber(latest.moneySpent) + toNumber(latest.emiMonthly) + toNumber(latest.miscellaneousCharges);
  const savings = income - outflow;
  const previousOutflow = toNumber(previous.moneySpent) + toNumber(previous.emiMonthly) + toNumber(previous.miscellaneousCharges);
  const spendingTrend = previousOutflow ? (outflow - previousOutflow) / previousOutflow : 0;

  return {
    monthsTracked: months.length,
    income,
    outflow,
    savings,
    creditScore: toNumber(latest.creditScore),
    loanBalance: toNumber(latest.loansOutstanding),
    emi: toNumber(latest.emiMonthly),
    avgIncome: average(months.map((item) => toNumber(item.activeIncome) + toNumber(item.passiveIncome))),
    avgOutflow: average(months.map((item) => toNumber(item.moneySpent) + toNumber(item.emiMonthly) + toNumber(item.miscellaneousCharges))),
    avgSpent: average(months.map((item) => toNumber(item.moneySpent))),
    avgMisc: average(months.map((item) => toNumber(item.miscellaneousCharges))),
    avgEmi: average(months.map((item) => toNumber(item.emiMonthly))),
    spendingTrend,
  };
}

export function buildForecast(profile, months, span) {
  if (!months.length) return [];
  return simulateLocalScenario(profile, months, 'baseline', 'xgboost', span);
}

export function buildInsight(question, profile, forecast) {
  const text = question.toLowerCase();
  if (!forecast.length) return {
    metric: 'expense',
    title: 'No records yet',
    answer: 'I don’t have a month to work from yet. Add income and spending in Records, then ask again.',
  };
  const next = forecast[0];
  const later = forecast[Math.min(forecast.length - 1, 11)] || next;
  const debtRatio = profile.income ? profile.emi / profile.income : 0;

  if (text.includes('expense') || text.includes('spend') || text.includes('inflation')) {
    return {
      metric: 'expense',
      title: 'Estimated spending',
      answer: `Your estimated spending is ${currency(next.expense)} next month and ${currency(later.expense)} in month ${Math.min(forecast.length,12)}. These estimates can change as prices and spending habits change.`,
    };
  }

  if (text.includes('income') || text.includes('salary') || text.includes('earn')) {
    return {
      metric: 'income',
      title: 'Estimated income',
      answer: `Your estimated income next month is ${currency(next.income)}. This includes earnings and other income.`,
    };
  }

  if (text.includes('save') || text.includes('surplus') || text.includes('cash')) {
    return {
      metric: 'savings',
      title: 'Money left next month',
      answer: `Next month, ${next.savings < 0 ? 'spending could exceed income by ' + currency(Math.abs(next.savings)) : next.savings === 0 ? 'income and spending could match' : 'you could have ' + currency(next.savings) + ' left after spending'}.`,
    };
  }

  if (text.includes('loan') || text.includes('emi') || text.includes('debt')) {
    return {
      metric: 'netWorth',
      title: 'Monthly loan payments',
      answer: profile.income > 0 ? 'Loan payments take about ' + Math.round(debtRatio * 100) + '% of your monthly income.' : 'Without income above zero, I can’t show loan payments as a share of income.',
    };
  }

  if (text.includes('house') || text.includes('mba') || text.includes('car') || text.includes('vehicle') || text.includes('goal')) {
    return {
      metric: 'savings',
      title: 'Planning a purchase',
      answer: `A monthly estimate alone can’t tell you whether a purchase fits your budget. Compare changes in Scenarios or try a car price in Decision Lab.`,
    };
  }

  return {
    metric: 'expense',
    title: 'Next month',
    answer: `I can give you a general estimate. Next month, income could be ${currency(next.income)} and spending could be ${currency(next.expense)}. The estimated difference is ${currency(next.savings)}.`,
  };
}

export const SCENARIO_PRESETS = {
  baseline: {
    id: 'baseline',
    name: 'Baseline Projection',
    badge: 'Standard',
    icon: 'baseline',
    color: 'var(--accent)',
    description: 'Current trajectory assuming steady earnings, standard 6.5% inflation, and regular spending habits.',
    incomeShock: 0.0,
    expenseShock: 0.0,
    debtShock: 0.0,
  },
  inflation: {
    id: 'inflation',
    name: 'Inflation Surge (+12%)',
    badge: 'Macro Shock',
    icon: 'inflation',
    color: 'var(--warn)',
    description: 'Simulates severe consumer price inflation driving up living costs and squeezing discretionary cashflow.',
    incomeShock: -0.01,
    expenseShock: 0.12,
    debtShock: 0.03,
  },
  home: {
    id: 'home',
    name: 'Home Purchase & Mortgage',
    badge: 'Milestone',
    icon: 'home',
    color: 'var(--success)',
    description: 'Higher monthly costs and an extra debt cost based on the outstanding balance.',
    incomeShock: 0.0,
    expenseShock: 0.18,
    debtShock: 0.11,
  },
  mba: {
    id: 'mba',
    name: 'Higher Education / MBA',
    badge: 'Career Investment',
    icon: 'mba',
    color: 'var(--chart-blue)',
    description: 'Reduced income growth and higher costs while studying.',
    incomeShock: -0.15,
    expenseShock: 0.09,
    debtShock: 0.08,
  },
  jobloss: {
    id: 'jobloss',
    name: 'Income Shock / Career Break',
    badge: 'Stress Test',
    icon: 'jobloss',
    color: 'var(--danger)',
    description: 'Income falls progressively while expenses and debt costs continue.',
    incomeShock: -0.45,
    expenseShock: 0.05,
    debtShock: 0.06,
  },
  downturn: {
    id: 'downturn',
    name: 'Market Downturn',
    badge: 'Macro Shock',
    icon: 'downturn',
    color: 'var(--danger)',
    description: 'Economic contraction with stagnant wage growth, modest living price hikes, and credit tightening.',
    incomeShock: -0.03,
    expenseShock: 0.03,
    debtShock: 0.05,
  },
  vehicle: {
    id: 'vehicle',
    name: 'Vehicle Purchase (Auto Loan)',
    badge: 'Asset Purchase',
    icon: 'vehicle',
    color: 'var(--chart-blue)',
    description: 'Higher running costs and an extra debt cost based on the outstanding balance.',
    incomeShock: 0.0,
    expenseShock: 0.08,
    debtShock: 0.1,
  },
};

export const MODEL_OPTIONS = [
  { id: 'xgboost', name: 'Balanced spending growth', tag: 'Balanced', speed: '< 20ms' },
  { id: 'lstm', name: 'Higher spending growth', tag: 'Trend Sensitive', speed: '< 45ms' },
  { id: 'prophet', name: 'Lower spending growth', tag: 'Seasonal', speed: '< 30ms' },
];

export function simulateLocalScenario(profile = {}, _months = [], scenarioKey = 'baseline', modelKey = 'xgboost', horizon = 12) {
  const p = profile || {};
  const scenario = SCENARIO_PRESETS[scenarioKey] || SCENARIO_PRESETS.baseline;
  const growthRate = modelKey === 'lstm' ? 0.04 : modelKey === 'prophet' ? 0.03 : 0.035;

  const baseIncome = p.income ?? p.avgIncome ?? 0;
  const baseExpense = p.outflow ?? p.avgOutflow ?? 0;
  const trend = p.spendingTrend || 0;
  const loanBalance = p.loanBalance || 0;

  let runningNetWorth = 0;
  const forecast = [];

  for (let index = 1; index <= horizon; index++) {
    const inflationLift = Math.pow(1 + 0.065 + scenario.expenseShock, index / 12);
    const behaviorLift = Math.pow(1 + growthRate + Math.max(-0.03, Math.min(0.08, trend / 2)), index / 12);
    const income = baseIncome * Math.pow(1 + scenario.incomeShock, index / 18);
    const expense = baseExpense * inflationLift * behaviorLift;
    const debtDrag = loanBalance * scenario.debtShock * 0.02;
    const savings = income - expense - debtDrag;
    runningNetWorth += savings;

    forecast.push({
      month: `M${index}`,
      index,
      income: Number(income.toFixed(2)),
      expense: Number(expense.toFixed(2)),
      savings: Number(savings.toFixed(2)),
      netWorth: Number(runningNetWorth.toFixed(2)),
      debtDrag,
    });
  }

  return forecast;
}

export function evaluateLocalAgents(profile = {}, _months = []) {
  const p = profile || {};
  const income = Math.max(p.income || p.avgIncome || 1, 1);
  const outflow = p.outflow || p.avgOutflow || 0;
  const savings = p.savings !== undefined ? p.savings : income - outflow;
  const creditScore = p.creditScore || 750;
  const emi = p.emi || 0;
  const trend = p.spendingTrend || 0;

  const spendingRatio = outflow / income;
  const savingsRate = savings / income;
  const dtiRatio = emi / income;

  return [
    {
      id: 'spending',
      name: 'Spending Intelligence Agent',
      icon: 'spending',
      color: 'var(--warn)',
      score: Math.max(20, Math.min(98, Math.round((1 - spendingRatio) * 100 + 40))),
      status: spendingRatio > 0.75 ? 'Higher spending' : spendingRatio > 0.6 ? 'Moderate' : 'Lower spending',
      headline: `${(spendingRatio * 100).toFixed(1)}% of income spent`,
      analysis:
        spendingRatio > 0.75
          ? 'More than three quarters of this month’s income went toward costs, including loan payments.'
          : trend > 0.08
          ? 'Spending rose by more than 8% compared with the previous record.'
          : 'Spending used no more than three quarters of this month’s income.',
      recommendation:
        spendingRatio > 0.75
          ? 'Open the month in Records to see how much went to living costs, loans and other charges.'
          : 'Compare this month with an earlier one in Records to see what changed.',
    },
    {
      id: 'investment',
      name: 'Investment & Wealth Agent',
      icon: 'investment',
      color: 'var(--success)',
      score: Math.max(15, Math.min(99, Math.round(savingsRate * 150 + 20))),
      status: savingsRate > 0.25 ? 'Higher savings' : savingsRate > 0.1 ? 'Moderate savings' : 'Limited savings',
      headline: `${(savingsRate * 100).toFixed(1)}% of income left`,
      analysis:
        savingsRate > 0.25
          ? 'More than a quarter of your income was left after costs.'
          : savingsRate > 0.1
          ? 'Between 10% and 25% of your income was left after costs.'
          : 'At most 10% of your income was left. A negative amount means costs exceeded income.',
      recommendation:
        savingsRate > 0.2
          ? 'Check whether this month was typical before using it to plan for the future.'
          : 'Compare your loan payments and living costs in Records to see how they affect the amount left.',
    },
    {
      id: 'risk',
      name: 'Risk & Exposure Agent',
      icon: 'risk',
      color: 'var(--accent)',
      score: Math.max(25, Math.min(99, Math.round((creditScore / 900) * 60 + (1 - Math.min(1, dtiRatio)) * 40))),
      status: dtiRatio > 0.4 ? 'Higher loan payments' : creditScore >= 750 ? 'Higher credit score' : 'Review credit score',
      headline: `Loan payments use ${(dtiRatio * 100).toFixed(1)}% of income · Credit score: ${creditScore}`,
      analysis:
        dtiRatio > 0.4
          ? 'More than 40% of monthly income went to loan payments.'
          : creditScore >= 750
          ? 'The recorded credit score is at least 750. This number alone cannot predict loan approval.'
          : 'The recorded credit score is below 750. Lenders can also consider income and existing debts.',
      recommendation:
        dtiRatio > 0.35
          ? 'Check the monthly payment and total amount still owed in Records. These are different amounts.'
          : 'Check that your recorded credit score and monthly payments are up to date.',
    },
    {
      id: 'goal',
      name: 'Milestone & Horizon Agent',
      icon: 'goal',
      color: 'var(--chart-blue)',
      score: Math.max(30, Math.min(96, Math.round(Math.min(1, Math.max(0, savings * 12) / 300000) * 100))),
      status: savings > 25000 ? 'Above ₹25,000 left' : '₹25,000 or less left',
      headline: savings > 0 ? 'Money left this month' : savings < 0 ? 'Spending exceeded income' : 'Income matched spending',
      analysis:
        savings > 25000
          ? 'More than ₹25,000 was left this month. How long it takes to reach a goal also depends on the target amount.'
          : 'This month’s balance alone cannot tell you when you can afford a purchase.',
      recommendation:
        savings > 20000
          ? 'Try a car price and a home savings target together in Decision Lab.'
          : 'Use Scenarios to see how a change in costs could affect future savings.',
    },
  ];
}
