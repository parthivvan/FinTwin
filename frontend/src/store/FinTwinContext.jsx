import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  askChatStream,
  healthCheck,
  fetchConversationsAPI,
  createConversationAPI,
  renameConversationAPI,
  deleteConversationAPI,
  fetchConversationMessagesAPI,
  clearChatMessagesAPI,
  fetchSuggestedPromptsAPI,
  fetchFinancialMonthsAPI,
} from '../api';
import { ensureRupees, currency, latestByMonth, toNumber, STORAGE_KEYS, loadStoredValue, storeValue } from '../lib/format';
import { buildProfile, buildForecast, buildInsight, demoMonths, evaluateLocalAgents } from '../lib/twinEngine';

const FinTwinContext = createContext(null);

const defaultInsight = {
  answer: 'Ask about spending, loan payments or savings.',
  metric: 'expense',
  title: 'Twin Outlook Baseline',
};

function getLocalSuggestedPrompts(profile) {
  const prompts = [];
  const surplus = profile?.savings ?? 0;
  const dti = profile?.income ? (profile.emi / profile.income) * 100 : 0;

  if (surplus < 0) {
    prompts.push({
      text: `I spent ${currency(Math.abs(surplus))} more than I received. What might I spend next month?`,
      category: 'risk',
    });
  } else {
    prompts.push({
      text: `I had ${currency(surplus)} left. What might I earn next month?`,
      category: 'growth',
    });
  }

  if (dti > 35) {
    prompts.push({
      text: `How much of my pay goes toward debt?`,
      category: 'debt',
    });
  } else {
    prompts.push({
      text: 'Can I afford a car loan?',
      category: 'debt',
    });
  }

  prompts.push({
    text: 'How could my spending change over time?',
    category: 'risk',
  });

  prompts.push({
    text: 'Where can I plan for a house?',
    category: 'milestone',
  });

  return prompts.slice(0, 4);
}

function clearAccountCache() {
  sessionStorage.removeItem('fintwinai:demo-decision');
  sessionStorage.removeItem('fintwinai:active-decision');
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith('fintwinai:') && ![STORAGE_KEYS.theme, STORAGE_KEYS.token].includes(key)) {
      localStorage.removeItem(key);
    }
  }
}

export function FinTwinProvider({ children }) {
  const [user, selectUser] = useState(() => {
    const stored = loadStoredValue(STORAGE_KEYS.user, null);
    const owner = localStorage.getItem('fintwinai:owner');
    if (!stored && !owner && !localStorage.getItem(STORAGE_KEYS.token)) return null;
    if (!stored || !localStorage.getItem(STORAGE_KEYS.token) || owner !== stored.email) {
      clearAccountCache();
      localStorage.removeItem(STORAGE_KEYS.token);
      return null;
    }
    return stored;
  });
  useEffect(() => {
    const observeSession = event => {
      if ([STORAGE_KEYS.token, 'fintwinai:owner'].includes(event.key) &&
          (localStorage.getItem('fintwinai:owner') !== user?.email || !localStorage.getItem(STORAGE_KEYS.token))) {
        sessionStorage.removeItem('fintwinai:active-decision');
        window.location.reload();
      }
    };
    window.addEventListener('storage',observeSession);
    return () => window.removeEventListener('storage',observeSession);
  },[user]);
  const setUser = (next) => {
    clearAccountCache();
    if (next) {
      localStorage.setItem('fintwinai:owner', next.email);
      storeValue(STORAGE_KEYS.user, next);
    } else {
      localStorage.removeItem(STORAGE_KEYS.token);
    }
    selectUser(next);
  };
  return <AccountSession key={user?.email || 'guest'} user={user} setUser={setUser}>{children}</AccountSession>;
}

function AccountSession({ children, user, setUser }) {
  const navigate = useNavigate();
  const prefix = 'fintwinai:' + (user?.email || 'guest') + ':';
  const loadPersonal = (key,fallback) => user ? loadStoredValue(prefix+key,fallback) : fallback;
  const [months, setMonths] = useState(() => loadPersonal(STORAGE_KEYS.months, user?.isDemo ? demoMonths : []));
  const [chat, setChat] = useState(() => {
    const raw = loadPersonal(STORAGE_KEYS.chat, []);
    return Array.isArray(raw) ? raw.map((m) => ({ ...m, text: ensureRupees(m.text) })) : [];
  });
  const [conversations, setConversations] = useState(() => {
    return loadPersonal('fintwinai:conversations', [
      { id: 'default', title: 'Main Advisory Thread', updatedAt: new Date().toISOString(), messageCount: 0 }
    ]);
  });
  const [currentConversationId, setCurrentConversationId] = useState(() => {
    return loadPersonal('fintwinai:current_conv_id', 'default');
  });
  const [chatByConv, setChatByConv] = useState(() => {
    return loadPersonal('fintwinai:chat_by_conv', {});
  });

  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const [question, setQuestion] = useState('');
  const [graphMetric, setGraphMetric] = useState('expense');
  const [graphSpan, setGraphSpan] = useState(12);
  const [graphType, setGraphType] = useState('bar');
  const [activeViz, setActiveViz] = useState(null);
  const [latestInsight, setLatestInsight] = useState(defaultInsight);
  const [modelAnswer, _setModelAnswer] = useState(null);
  const [backendOnline, setBackendOnline] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState(null);
  const [remotePrompts, setRemotePrompts] = useState(null);

  const abortControllerRef = useRef(null);
  const initialThread = useRef(currentConversationId);
  const historyRevision = useRef(0);

  useEffect(() => {
    if (!user || localStorage.getItem('fintwinai:owner') !== user.email) return;
    storeValue(prefix+STORAGE_KEYS.months,months);
    storeValue(prefix+STORAGE_KEYS.chat,chat);
    storeValue(prefix+'fintwinai:conversations',conversations);
    storeValue(prefix+'fintwinai:current_conv_id',currentConversationId);
    storeValue(prefix+'fintwinai:chat_by_conv',chatByConv);
  },[user,prefix,months,chat,conversations,currentConversationId,chatByConv]);

  useEffect(() => {
    storeValue(STORAGE_KEYS.theme, theme);
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Restore once per account. Creating a thread during a send must not
  // refetch a partial history and overwrite the streamed reply.
  useEffect(() => {
    if (!user || user.isDemo) return;
    let isMounted = true;
    const revision = historyRevision.current;
    const canRestore = () => isMounted && revision === historyRevision.current;
    async function syncConvs() {
      try {
        const remoteConvs = await fetchConversationsAPI();
        if (canRestore() && Array.isArray(remoteConvs) && remoteConvs.length > 0) {
          setConversations(remoteConvs);
          const activeId = remoteConvs.some((c) => c.id === initialThread.current)
            ? initialThread.current
            : remoteConvs[0].id;
          setCurrentConversationId(activeId);
          try {
            const msgs = await fetchConversationMessagesAPI(activeId);
            if (canRestore() && Array.isArray(msgs) && msgs.length > 0) {
              const formatted = msgs.map((m) => ({
                id: m.id,
                role: m.role,
                text: ensureRupees(m.content),
                metric: m.metric,
                title: m.title,
                date: m.created_at ? new Date(m.created_at).toLocaleDateString() : 'Today',
              }));
              setChat(formatted);
              setChatByConv((prev) => ({ ...prev, [activeId]: formatted }));
            }
          } catch {
            // keep local
          }
        }
      } catch {
        // use local storage
      }
    }
    syncConvs();
    return () => { isMounted = false; };
  }, [user]);

  // Periodic health check
  useEffect(() => {
    let isMounted = true;
    const check = async () => {
      const res = await healthCheck();
      if (isMounted) setBackendOnline(res.status === 'ok');
    };
    check();
    const interval = setInterval(check, 15000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Fetch suggested prompts from backend
  useEffect(() => {
    if (!backendOnline || !months.length || user?.isDemo) return;
    let isMounted = true;
    async function loadPrompts() {
      try {
        const data = await fetchSuggestedPromptsAPI(months);
        if (isMounted && Array.isArray(data) && data.length > 0) {
          setRemotePrompts(data);
        }
      } catch {
        // fallback to local
      }
    }
    loadPrompts();
    return () => { isMounted = false; };
  }, [backendOnline, months, user?.isDemo]);

  useEffect(() => {
    if (!user || !backendOnline || user.isDemo) return;
    let isMounted = true;

    async function loadFinancialMonths() {
      try {
        const remoteMonths = await fetchFinancialMonthsAPI();
        if (!isMounted || !Array.isArray(remoteMonths)) return;
        setMonths(remoteMonths.map((month) => ({
          id: month.id,
          month: month.month,
          activeIncome: month.active_income,
          passiveIncome: month.passive_income,
          creditScore: month.credit_score,
          loansOutstanding: month.loans_outstanding,
          emiMonthly: month.emi_monthly,
          miscellaneousCharges: month.miscellaneous_charges,
          moneySpent: month.money_spent,
          transactions: month.transactions || [],
        })));
      } catch {
        // Keep locally entered records when the authenticated ledger is unavailable.
      }
    }

    loadFinancialMonths();
    return () => { isMounted = false; };
  }, [backendOnline, user]);

  const toggleTheme = () => {
    setTheme((current) => (current === 'light' ? 'dark' : 'light'));
  };

  const handleQuickDemo = () => {
    setUser({ name: 'Expo Judge / Mentor', email: 'judge@projectexpo.ai', isDemo: true });
    localStorage.setItem(STORAGE_KEYS.token, 'demo-token');
    setMonths(demoMonths.map((m) => ({ ...m, id: `${m.month}-${Math.random()}` })));
    navigate('/dashboard');
  };

  const handleLogout = () => {
    setUser(null);
    try {
      localStorage.removeItem(STORAGE_KEYS.token);
    } catch {
      // ignore
    }
  };

  const profile = useMemo(() => buildProfile(months), [months]);
  const forecast = useMemo(() => buildForecast(profile, months, graphSpan), [profile, months, graphSpan]);

  const summaryCards = useMemo(() => {
    const first = forecast[0] || { expense: 0, income: 0, savings: 0, netWorth: 0 };
    const last = forecast[forecast.length - 1] || first;
    return [
      { id: 'expense', label: 'Projected Expenses', value: currency(last.expense), sub: `Starts near ${currency(first.expense)}`, icon: '💸' },
      { id: 'income', label: 'Projected Inflows', value: currency(last.income), sub: `Starts near ${currency(first.income)}`, icon: '💰' },
      { id: 'savings', label: 'Projected Savings', value: currency(last.savings), sub: `Starts near ${currency(first.savings)}`, icon: '🐘' },
      { id: 'netWorth', label: 'Cumulative cash flow', value: currency(last.netWorth), sub: `Starts near ${currency(first.netWorth)}`, icon: '💎' },
    ];
  }, [forecast]);
  const pieData = useMemo(() => {
    const latest = latestByMonth(months);
    if (!latest) return [];
    const income = toNumber(latest.activeIncome) + toNumber(latest.passiveIncome);
    const moneySpent = toNumber(latest.moneySpent);
    const emi = toNumber(latest.emiMonthly);
    const misc = toNumber(latest.miscellaneousCharges);
    const savings = income - moneySpent - emi - misc;

    return [
      { name: 'Living Expenses', value: moneySpent, color: 'var(--accent)' },
      { name: 'EMI Obligations', value: emi, color: 'var(--accent)' },
      { name: 'Misc Fees', value: misc, color: 'var(--warn)' },
      {
        name: savings >= 0 ? 'Investable Savings' : 'Monthly Deficit',
        value: Math.abs(savings),
        color: savings >= 0 ? 'var(--success)' : 'var(--danger)',
      },
    ];
  }, [months]);

  // Contextual suggested prompts computed from profile or backend
  const suggestedPrompts = useMemo(() => {
    if (remotePrompts && remotePrompts.length > 0) return remotePrompts;
    return getLocalSuggestedPrompts(profile);
  }, [profile, remotePrompts]);

  const abortStream = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
    setLoading(false);
  };

  const clearActiveViz = () => {
    setActiveViz(null);
  };

  // Conversation operations with backend API synchronization and per-thread persistence
  const createNewConversation = async (title = 'New Conversation') => {
    historyRevision.current++;
    let newId = `conv-${Date.now()}`;
    if (user && backendOnline) {
      try {
        const res = await createConversationAPI(title);
        if (res?.id) newId = res.id;
      } catch {
        // fallback to local id
      }
    }
    const newConv = {
      id: newId,
      title,
      updatedAt: new Date().toISOString(),
      messageCount: 0,
    };
    setConversations((prev) => [newConv, ...prev]);
    setCurrentConversationId(newId);
    setChat([]);
    setChatByConv((prev) => ({ ...prev, [newId]: [] }));
    clearActiveViz();
    return newId;
  };

  const renameConversation = async (id, newTitle) => {
    const cleanTitle = newTitle.trim() || 'Untitled';
    if (user && backendOnline && !id.startsWith('conv-') && id !== 'default') {
      try {
        await renameConversationAPI(id, cleanTitle);
      } catch {
        // ignore
      }
    }
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: cleanTitle, updatedAt: new Date().toISOString() } : c))
    );
  };

  const deleteConversation = async (id) => {
    historyRevision.current++;
    if (user && backendOnline && !id.startsWith('conv-') && id !== 'default') {
      try {
        await deleteConversationAPI(id);
      } catch {
        // ignore
      }
    }
    setConversations((prev) => {
      const filtered = prev.filter((c) => c.id !== id);
      if (currentConversationId === id) {
        if (filtered.length > 0) {
          const nextId = filtered[0].id;
          setCurrentConversationId(nextId);
          setChat(chatByConv[nextId] || []);
        } else {
          const freshId = `conv-${Date.now()}`;
          setCurrentConversationId(freshId);
          setChat([]);
          return [{ id: freshId, title: 'New Conversation', updatedAt: new Date().toISOString(), messageCount: 0 }];
        }
      }
      return filtered;
    });
    setChatByConv((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (currentConversationId === id) {
      clearActiveViz();
    }
  };

  const switchConversation = async (id) => {
    const revision = ++historyRevision.current;
    setCurrentConversationId(id);
    const cached = chatByConv[id] || [];
    setChat(cached);
    if (user && backendOnline && !id.startsWith('conv-') && id !== 'default') {
      try {
        const msgs = await fetchConversationMessagesAPI(id);
        if (revision === historyRevision.current && Array.isArray(msgs)) {
          const formatted = msgs.map((m) => ({
            id: m.id,
            role: m.role,
            text: ensureRupees(m.content),
            metric: m.metric,
            title: m.title,
            date: m.created_at ? new Date(m.created_at).toLocaleDateString() : 'Today',
          }));
          setChat(formatted);
          setChatByConv((prev) => ({ ...prev, [id]: formatted }));
        }
      } catch {
        // keep local cached
      }
    }
  };

  const clearChat = () => {
    if (window.confirm('Are you sure you want to clear this conversation thread?')) {
      historyRevision.current++;
      setChat([]);
      setChatByConv((prev) => ({ ...prev, [currentConversationId]: [] }));
      clearActiveViz();
      const isDemo = Boolean(user?.isDemo || localStorage.getItem(STORAGE_KEYS.token) === 'demo-token');
      if (user && !isDemo && backendOnline && !currentConversationId.startsWith('conv-') && currentConversationId !== 'default') {
        clearChatMessagesAPI().catch(() => {});
      }
    }
  };

  const handleQuestionSend = async (event, retryText = null) => {
    if (event && event.preventDefault) event.preventDefault();
    const text = (retryText || question).trim();
    if (!text) return;
    if (/\b(car|vehicle)\b/i.test(text) && /buy|afford|cost|price|loan|spend/i.test(text)) {
      navigate('/decision?' + new URLSearchParams({ question: text }));
      return;
    }

    historyRevision.current++;
    setChatError(null);
    const forecastData = buildForecast(profile, months, graphSpan);
    const localInsight = buildInsight(text, profile, forecastData);
    setLatestInsight(localInsight);

    const isDemo = Boolean(user?.isDemo || localStorage.getItem(STORAGE_KEYS.token) === 'demo-token');

    // Resolve real backend conversation if user is online and logged in
    let effectiveConvId = currentConversationId;
    if (user && !isDemo && backendOnline && (effectiveConvId === 'default' || effectiveConvId.startsWith('conv-'))) {
      try {
        const initialTitle = text.length > 38 ? `${text.slice(0, 38)}...` : text;
        const res = await createConversationAPI(initialTitle);
        if (res?.id) {
          effectiveConvId = res.id;
          setCurrentConversationId(effectiveConvId);
          setConversations((prev) =>
            prev.map((c) => (c.id === currentConversationId ? { ...c, id: effectiveConvId, title: initialTitle } : c))
          );
        }
      } catch {
        // continue with existing id
      }
    }

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
      date: 'Today',
      conversationId: effectiveConvId,
    };

    setChat((current) => {
      const updated = [...current, userMsg];
      setChatByConv((prev) => ({ ...prev, [effectiveConvId]: updated }));
      return updated;
    });
    setQuestion('');
    setLoading(true);
    setIsStreaming(true);

    // Auto-update conversation title if it's currently default/new
    const autoTitle = text.length > 38 ? `${text.slice(0, 38)}...` : text;
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id === effectiveConvId && (c.title === 'New Conversation' || c.title === 'Main Advisory Thread')) {
          return { ...c, title: autoTitle, updatedAt: new Date().toISOString() };
        }
        return c;
      })
    );
    if (user && !isDemo && backendOnline && !effectiveConvId.startsWith('conv-') && effectiveConvId !== 'default') {
      renameConversationAPI(effectiveConvId, autoTitle).catch(() => {});
    }

    // Assistant placeholder for streaming
    const assistantId = `assistant-${Date.now()}`;
    const localAgentsList = evaluateLocalAgents(profile, months);
    const localAgentsMap = {};
    localAgentsList.forEach((a) => {
      if (!months.length || (!profile.income && a.id !== 'goal') || (a.id === 'risk' && !profile.creditScore)) return;
      localAgentsMap[a.id] = {
        agent: a.name,
        score: a.score,
        status: a.status,
        headline: a.headline,
        signal: a.recommendation,
        metric: (a.score / 100).toFixed(2),
        localSummary: true,
      };
    });

    let currentStreamedText = '';
    let structuredMeta = null;

    if (isDemo || !backendOnline) {
      // Local deterministic execution without unauthorized backend calls
      currentStreamedText = localInsight.answer;
      setIsStreaming(false);
      setLoading(false);
    } else {
      // Create abort controller for stop button
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        await askChatStream(
          text,
          months,
          {
            onStart: () => {
              setChat((prev) => {
                const updated = [
                  ...prev,
                  {
                    id: assistantId,
                    role: 'assistant',
                    text: '',
                    metric: localInsight.metric,
                    title: 'Supervisor Consensus',
                    date: 'Today',
                    source: 'multi-agent-stream',
                    agents: localAgentsMap,
                    conversationId: effectiveConvId,
                    isStreaming: true,
                  },
                ];
                setChatByConv((p) => ({ ...p, [effectiveConvId]: updated }));
                return updated;
              });
            },
            onToken: (token) => {
              currentStreamedText += token;
              setChat((prev) => {
                const updated = prev.map((m) =>
                  m.id === assistantId ? { ...m, text: ensureRupees(currentStreamedText) } : m
                );
                setChatByConv((p) => ({ ...p, [effectiveConvId]: updated }));
                return updated;
              });
            },
            onMetadata: (meta) => {
              structuredMeta = meta;
            },
            onError: (errPayload) => {
              console.error('SSE error:', errPayload);
              setChatError(errPayload?.error || errPayload?.message || 'Chat stream encountered an error.');
            },
            onDone: () => {
              // Stream complete
            },
            signal: controller.signal,
          },
          graphSpan,
          'xgboost',
          'baseline',
          effectiveConvId || null,
        );

        setBackendOnline(true);
      } catch (err) {
        if (err.name === 'AbortError') {
          // User clicked stop
        } else {
          // Fallback to local deterministic execution
          setBackendOnline(false);
          const fallbackText = localInsight.answer;
          currentStreamedText = fallbackText;
        }
      } finally {
        setIsStreaming(false);
        setLoading(false);
        abortControllerRef.current = null;
      }
    }

    const finalAnswer = ensureRupees(currentStreamedText || localInsight.answer);

    // Apply metadata or construct deterministic local structured answer
    const finalMsg = {
      id: assistantId,
      role: 'assistant',
      text: finalAnswer,
      metric: structuredMeta?.viz_payload?.metric || localInsight.metric,
      title: structuredMeta ? `Consensus (${structuredMeta.verdict || 'Calibrated'})` : localInsight.title,
      date: 'Today',
      source: backendOnline ? 'FastAPI Deterministic Engine' : 'Local Twin Engine',
      agents: structuredMeta?.agents || localAgentsMap,
      collaborationRounds: structuredMeta?.collaboration_rounds || 4,
      collaborationLog: structuredMeta?.collaboration_log || [],
      verdict: structuredMeta?.verdict || (!months.length ? null : profile.savings >= 0 ? 'Income covers recorded costs' : 'Spending exceeds income'),
      verdictTone: structuredMeta?.verdict_tone || (profile.savings > 0 ? 'good' : profile.savings < 0 ? 'alert' : 'warn'),
      keyFigures: structuredMeta?.key_figures?.map((figure) =>
        figure.label === 'Credit Score' && Number(figure.value) === 0
          ? { ...figure, value: 'Not entered' }
          : figure
      ) || (!months.length ? [] : [
        { label: 'Money received', value: currency(profile.income) },
        { label: 'Money spent', value: currency(profile.outflow) },
        { label: 'Money left', value: currency(profile.savings) },
      ]),
      assumptions: structuredMeta?.assumptions || (!months.length ? [] : [
        'Based on monthly records',
        'Assumes prices rise by 6.5% a year',
      ]),
      confidence: structuredMeta?.confidence ?? null,
      mathSteps: structuredMeta?.math_steps || (!months.length ? [] : [
        `1. Monthly Income: ${currency(profile.income)}`,
        `2. Spending, loan payments and fees: ${currency(profile.outflow)}`,
        `3. Money left: ${currency(profile.savings)}`,
      ]),
      vizPayload: structuredMeta?.viz_payload || null,
      disclaimer: 'Estimates, not financial advice.',
      conversationId: effectiveConvId,
      isStreaming: false,
    };

    setChat((prev) => {
      const existing = prev.find((m) => m.id === assistantId);
      const updated = existing
        ? prev.map((m) => (m.id === assistantId ? finalMsg : m))
        : [...prev, finalMsg];
      setChatByConv((p) => ({ ...p, [effectiveConvId]: updated }));
      return updated;
    });

    if (finalMsg.vizPayload) {
      setActiveViz(finalMsg.vizPayload);
      if (finalMsg.vizPayload.metric) {
        setGraphMetric(finalMsg.vizPayload.metric);
      }
    }
  };

  const retryLastQuestion = (msgText) => {
    handleQuestionSend(null, msgText);
  };

  const value = {
    user, setUser,
    months, setMonths,
    profile,
    chat, setChat,
    clearChat,
    theme, toggleTheme,
    forecast,
    pieData,
    graphMetric, setGraphMetric,
    graphSpan, setGraphSpan,
    graphType, setGraphType,
    summaryCards,
    question, setQuestion,
    handleQuestionSend,
    retryLastQuestion,
    loading, backendOnline,
    modelAnswer, latestInsight,
    handleQuickDemo, handleLogout,
    demoMonths,
    activeViz, setActiveViz, clearActiveViz,
    isStreaming, abortStream,
    conversations, currentConversationId,
    createNewConversation, renameConversation, deleteConversation, switchConversation,
    suggestedPrompts,
    chatError, setChatError,
  };

  return <FinTwinContext.Provider value={value}>{children}</FinTwinContext.Provider>;
}

/* eslint-disable react-refresh/only-export-components */
export function useFinTwin() {
  const ctx = useContext(FinTwinContext);
  if (!ctx) {
    throw new Error('useFinTwin must be used within a <FinTwinProvider>.');
  }
  return ctx;
}
